"use client";

import { withBase } from "@/lib/basePath";
import * as THREE from "three";
import { cine } from "@/lib/config/cinematics";
import { CLIP_NAMES, type ClipMeta, type ClipMetaMap, type ClipName } from "@/lib/director";
import { PLACEHOLDER_CELL, PLACEHOLDER_CLIPS, paintPlaceholderClip } from "@/lib/placeholders/avatar";

/** Format of /public/avatar/manifest.json written by scripts/process-avatar.mjs. */
export interface AvatarManifestClip {
  frameCount: number;
  fps: number;
  loop: boolean;
  anchor: { x: number; y: number };
  footContacts?: { left: number[]; right: number[] };
  /** Hand-edited contacts; wins over the detected ones and survives re-processing. */
  footContactsOverride?: { left: number[]; right: number[] };
  strideMeters?: number;
  facing?: "left" | "right";
}

export interface AvatarManifest {
  version: number;
  frame: { width: number; height: number };
  mobileFrame: { width: number; height: number };
  /** Feet anchor and top of head, in desktop-frame pixels (identical for all clips after union crop). */
  anchor: { x: number; y: number };
  headTop: number;
  clips: Record<ClipName, AvatarManifestClip>;
}

export interface FrameRef {
  texture: THREE.Texture;
  /** u0, v0, uw, vh in texture space. */
  rect: THREE.Vector4;
}

export interface AvatarLibrary {
  source: "real" | "placeholder";
  meta: ClipMetaMap;
  frames: Record<ClipName, FrameRef[]>;
  /** Plane size in metres and feet anchor (normalised, origin top-left). */
  planeWidth: number;
  planeHeight: number;
  anchor: [number, number];
  /** Anchor in source pixels, for the debug overlay. */
  anchorPx: [number, number];
  texelSize: [number, number];
  dispose: () => void;
}

const ATLAS_MAX = 4096;

function atlasTexture(canvas: HTMLCanvasElement): THREE.Texture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

function contactsOf(c: AvatarManifestClip): number[] {
  const src = c.footContactsOverride ?? c.footContacts;
  if (!src) return [];
  return [...src.left, ...src.right].sort((a, b) => a - b);
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = "async";
  img.src = withBase(url);
  await img.decode();
  return img;
}

async function loadReal(manifest: AvatarManifest, isMobile: boolean, onProgress: (p: number) => void): Promise<AvatarLibrary> {
  const set = isMobile ? manifest.mobileFrame : manifest.frame;
  const prefix = isMobile ? "/avatar/mobile" : "/avatar";
  const cellH = Math.min(set.height, isMobile ? cine.performance.atlasCellMobile : cine.performance.atlasCellDesktop);
  const scale = cellH / set.height;
  const cellW = Math.round(set.width * scale);
  const cols = Math.max(1, Math.floor(ATLAS_MAX / cellW));
  const rowsPerPage = Math.max(1, Math.floor(ATLAS_MAX / cellH));
  const perPage = cols * rowsPerPage;
  const total = CLIP_NAMES.reduce((a, c) => a + manifest.clips[c].frameCount, 0);
  let done = 0;

  const frames = {} as Record<ClipName, FrameRef[]>;
  const meta = {} as ClipMetaMap;
  const textures: THREE.Texture[] = [];

  for (const clip of CLIP_NAMES) {
    const mc = manifest.clips[clip];
    const n = mc.frameCount;
    const pages = Math.ceil(n / perPage);
    const refs: FrameRef[] = [];
    for (let p = 0; p < pages; p++) {
      const count = Math.min(perPage, n - p * perPage);
      const rows = Math.ceil(count / cols);
      const canvas = document.createElement("canvas");
      canvas.width = Math.min(count, cols) * cellW;
      canvas.height = rows * cellH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("2D canvas unavailable");
      ctx.imageSmoothingQuality = "high";
      const urls = Array.from({ length: count }, (_, i) => `${prefix}/${clip}/${String(p * perPage + i + 1).padStart(4, "0")}.webp`);
      const batch = 8;
      for (let i = 0; i < urls.length; i += batch) {
        const imgs = await Promise.all(urls.slice(i, i + batch).map(loadImage));
        imgs.forEach((img, k) => {
          const idx = i + k;
          ctx.drawImage(img, (idx % cols) * cellW, Math.floor(idx / cols) * cellH, cellW, cellH);
        });
        done += imgs.length;
        onProgress(done / total);
      }
      const tex = atlasTexture(canvas);
      textures.push(tex);
      for (let i = 0; i < count; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        refs.push({
          texture: tex,
          rect: new THREE.Vector4((col * cellW) / canvas.width, 1 - ((row + 1) * cellH) / canvas.height, cellW / canvas.width, cellH / canvas.height),
        });
      }
    }
    frames[clip] = refs;
    meta[clip] = {
      frameCount: n,
      fps: mc.fps,
      loop: mc.loop,
      contacts: contactsOf(mc),
      strideMeters: mc.strideMeters ?? 1.3,
      facing: mc.facing ?? "right",
    };
  }

  const charPx = manifest.anchor.y - manifest.headTop;
  const planeHeight = (manifest.frame.height * cine.avatar.heightMeters) / charPx;
  return {
    source: "real",
    meta,
    frames,
    planeHeight,
    planeWidth: (planeHeight * manifest.frame.width) / manifest.frame.height,
    anchor: [manifest.anchor.x / manifest.frame.width, manifest.anchor.y / manifest.frame.height],
    anchorPx: [manifest.anchor.x, manifest.anchor.y],
    texelSize: [1 / cellW, 1 / cellH],
    dispose: () => textures.forEach((t) => t.dispose()),
  };
}

/** Clip timing of the placeholder clips, without painting them (the 3D scene only needs timing). */
export function placeholderMeta(): ClipMetaMap {
  const meta = {} as ClipMetaMap;
  for (const clip of CLIP_NAMES) {
    const spec = PLACEHOLDER_CLIPS[clip];
    meta[clip] = { frameCount: spec.frameCount, fps: 24, loop: spec.loop, contacts: spec.contacts, strideMeters: spec.strideMeters, facing: "right" };
  }
  return meta;
}

async function loadPlaceholder(onProgress: (p: number) => void): Promise<AvatarLibrary> {
  const frames = {} as Record<ClipName, FrameRef[]>;
  const meta = {} as ClipMetaMap;
  const textures: THREE.Texture[] = [];
  const { width, height, anchorX, anchorY, headTop } = PLACEHOLDER_CELL;
  for (let c = 0; c < CLIP_NAMES.length; c++) {
    const clip = CLIP_NAMES[c];
    const spec = PLACEHOLDER_CLIPS[clip];
    const { canvas, cols } = paintPlaceholderClip(clip);
    const tex = atlasTexture(canvas);
    textures.push(tex);
    frames[clip] = Array.from({ length: spec.frameCount }, (_, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      return {
        texture: tex,
        rect: new THREE.Vector4((col * width) / canvas.width, 1 - ((row + 1) * height) / canvas.height, width / canvas.width, height / canvas.height),
      };
    });
    const m: ClipMeta = { frameCount: spec.frameCount, fps: 24, loop: spec.loop, contacts: spec.contacts, strideMeters: spec.strideMeters, facing: "right" };
    meta[clip] = m;
    onProgress((c + 1) / CLIP_NAMES.length);
    await new Promise<void>((r) => setTimeout(r, 0));
  }
  const planeHeight = (height * cine.avatar.heightMeters) / (anchorY - headTop);
  return {
    source: "placeholder",
    meta,
    frames,
    planeHeight,
    planeWidth: (planeHeight * width) / height,
    anchor: [anchorX / width, anchorY / height],
    anchorPx: [anchorX, anchorY],
    texelSize: [1 / width, 1 / height],
    dispose: () => textures.forEach((t) => t.dispose()),
  };
}

export async function loadAvatarLibrary(index: Set<string>, isMobile: boolean, onProgress: (p: number) => void): Promise<AvatarLibrary> {
  if (index.has("/avatar/manifest.json")) {
    try {
      const manifest = (await fetch(withBase("/avatar/manifest.json"), { cache: "no-store" }).then((r) => r.json())) as AvatarManifest;
      const hasMobile = index.has("/avatar/mobile/") || [...index].some((f) => f.startsWith("/avatar/mobile/"));
      return await loadReal(manifest, isMobile && hasMobile, onProgress);
    } catch (err) {
      console.warn("Avatar manifest found but frames failed to load; using placeholder.", err);
    }
  }
  return loadPlaceholder(onProgress);
}
