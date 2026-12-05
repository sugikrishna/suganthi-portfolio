"use client";

import * as THREE from "three";
import { rng } from "@/lib/math";

/**
 * Physically based surface detail without downloads: normal and roughness maps derived from the
 * procedural colour textures (height = luminance), plus tileable micro-detail maps (plaster,
 * concrete, knit, brushed metal, wood grain) for materials that have no colour map.
 */

const MAX = 1024;

function readPixels(src: CanvasImageSource & { width: number; height: number }, max = MAX): { data: Uint8ClampedArray; w: number; h: number } {
  const scale = Math.min(1, max / Math.max(src.width, src.height));
  const w = Math.max(4, Math.round(src.width * scale));
  const h = Math.max(4, Math.round(src.height * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.drawImage(src, 0, 0, w, h);
  return { data: ctx.getImageData(0, 0, w, h).data, w, h };
}

/** Separable box blur with wrap-around (keeps the map tileable). */
function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  if (r <= 0) return src;
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const n = r * 2 + 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += src[y * w + ((x + k + w) % w)];
      tmp[y * w + x] = s / n;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += tmp[((y + k + h) % h) * w + x];
      out[y * w + x] = s / n;
    }
  }
  return out;
}

function mapTexture(canvas: HTMLCanvasElement, like?: THREE.Texture): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  if (like) {
    t.repeat.copy(like.repeat);
    t.offset.copy(like.offset);
    t.wrapS = like.wrapS;
    t.wrapT = like.wrapT;
  }
  t.needsUpdate = true;
  return t;
}

/** Height field → tangent-space normal map canvas (OpenGL convention, +Y up). */
function normalCanvas(height: Float32Array, w: number, h: number, strength: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  const img = ctx.createImageData(w, h);
  const at = (x: number, y: number) => height[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) * strength;
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function roughCanvas(height: Float32Array, w: number, h: number, base: number, range: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  const img = ctx.createImageData(w, h);
  let mean = 0;
  for (let i = 0; i < height.length; i++) mean += height[i];
  mean /= height.length;
  for (let i = 0; i < height.length; i++) {
    // Recesses (darker) collect grime and read rougher; raised areas are worn smoother.
    const v = Math.min(1, Math.max(0.02, base + (mean - height[i]) * range * 2)) * 255;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export interface SurfaceOptions {
  /** Normal strength (Sobel gain on 0..1 height). */
  strength?: number;
  /** Pre-blur radius in pixels: higher = broader bumps. */
  blur?: number;
  /** Roughness map: base value and how much it varies with the height. */
  roughness?: number;
  roughnessRange?: number;
  normalScale?: number;
  /** Largest side (px) the maps are computed at. */
  maxSize?: number;
}

/**
 * Gives a material with a canvas colour map matching normal + roughness maps. Returns the new
 * textures so the caller can dispose them.
 */
export function addSurfaceFromMap(material: THREE.MeshStandardMaterial, opts: SurfaceOptions = {}): THREE.Texture[] {
  const map = material.map;
  const img = map?.image as (HTMLCanvasElement | undefined);
  if (!map || !img || typeof img.getContext !== "function") return [];
  const { data, w, h } = readPixels(img, opts.maxSize ?? MAX);
  let height: Float32Array<ArrayBufferLike> = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) height[i] = (data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114) / 255;
  height = blur(height, w, h, opts.blur ?? 1);
  const normal = mapTexture(normalCanvas(height, w, h, opts.strength ?? 2.5), map);
  const rough = mapTexture(roughCanvas(height, w, h, opts.roughness ?? material.roughness, opts.roughnessRange ?? 0.35), map);
  material.normalMap = normal;
  material.normalScale.setScalar(opts.normalScale ?? 1);
  material.roughnessMap = rough;
  material.roughness = 1;
  material.needsUpdate = true;
  return [normal, rough];
}

/* ------------------------------------------------------------------ */
/* Tileable micro-detail                                               */
/* ------------------------------------------------------------------ */

/** Periodic value noise (period p cells) so the map tiles seamlessly. */
function periodicNoise(seed: number, p: number): (x: number, y: number) => number {
  const r = rng(seed);
  const grid = new Float32Array(p * p).map(() => r());
  const g = (x: number, y: number) => grid[(((y % p) + p) % p) * p + (((x % p) + p) % p)];
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = g(xi, yi) + (g(xi + 1, yi) - g(xi, yi)) * u;
    const b = g(xi, yi + 1) + (g(xi + 1, yi + 1) - g(xi, yi + 1)) * u;
    return a + (b - a) * v;
  };
}

export type MicroKind = "plaster" | "concrete" | "knit" | "denim" | "metal" | "wood" | "skin" | "leather";

const cache = new Map<MicroKind, { normal: THREE.Texture; rough: THREE.Texture; users: number }>();

function microHeight(kind: MicroKind, S: number): Float32Array {
  const hgt = new Float32Array(S * S);
  const o = [periodicNoise(11, 8), periodicNoise(12, 16), periodicNoise(13, 32), periodicNoise(14, 64), periodicNoise(15, 128)];
  const fbm = (u: number, v: number, oct: number) => {
    let s = 0;
    let a = 0.5;
    for (let k = 0; k < oct; k++) {
      const per = 8 << k;
      s += a * o[k](u * per, v * per);
      a *= 0.5;
    }
    return s;
  };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      let h = 0;
      switch (kind) {
        case "plaster":
          h = fbm(u, v, 5) + 0.25 * Math.max(0, o[3](u * 64, v * 64) - 0.7);
          break;
        case "concrete":
          h = fbm(u, v, 5) * 0.8 + (o[4](u * 128, v * 128) > 0.86 ? -0.3 : 0);
          break;
        case "knit": {
          // Rows of interlocking V loops.
          const rows = 48;
          const cols = 64;
          const ry = (v * rows) % 1;
          const cx = (u * cols) % 1;
          const loop = Math.sin(Math.PI * cx) * Math.sin(Math.PI * ((ry + Math.abs(cx - 0.5) * 0.6) % 1));
          h = loop * 0.8 + fbm(u, v, 3) * 0.2;
          break;
        }
        case "denim": {
          const t = ((u + v) * 160) % 1;
          h = Math.sin(t * Math.PI) * 0.6 + o[4](u * 128, v * 128) * 0.4;
          break;
        }
        case "metal":
          h = o[4](u * 128, v * 4) * 0.7 + o[3](u * 64, v * 2) * 0.3;
          break;
        case "wood": {
          const ring = Math.sin((v * 22 + fbm(u, v, 3) * 3) * Math.PI * 2) * 0.5 + 0.5;
          h = ring * 0.6 + o[4](u * 128, v * 8) * 0.4;
          break;
        }
        case "skin":
          h = fbm(u, v, 5) * 0.6 + (o[4](u * 128, v * 128) > 0.8 ? -0.4 : 0);
          break;
        case "leather":
          h = Math.abs(o[3](u * 64, v * 64) - 0.5) * 2 * 0.7 + fbm(u, v, 4) * 0.3;
          break;
      }
      hgt[y * S + x] = h;
    }
  }
  return hgt;
}

const MICRO_STRENGTH: Record<MicroKind, number> = { plaster: 3, concrete: 3.5, knit: 2.2, denim: 1.6, metal: 0.8, wood: 1.6, skin: 0.9, leather: 2 };

/** Shared, cached micro-detail maps. Call releaseMicro() when a material using one is disposed. */
export function microMaps(kind: MicroKind): { normal: THREE.Texture; rough: THREE.Texture } {
  let entry = cache.get(kind);
  if (!entry) {
    const S = 512;
    const h = microHeight(kind, S);
    entry = { normal: mapTexture(normalCanvas(h, S, S, MICRO_STRENGTH[kind])), rough: mapTexture(roughCanvas(h, S, S, 0.5, 0.25)), users: 0 };
    cache.set(kind, entry);
  }
  entry.users++;
  return entry;
}

export function releaseMicro(kind: MicroKind): void {
  const e = cache.get(kind);
  if (!e) return;
  e.users--;
  if (e.users <= 0) {
    e.normal.dispose();
    e.rough.dispose();
    cache.delete(kind);
  }
}

/**
 * Adds tileable micro-detail to a material. `tile` is the world size (m) of one repeat; geometry
 * UVs are assumed to span roughly 1 m (unit boxes scaled per mesh are close enough at this scale).
 */
export function addMicro(material: THREE.MeshStandardMaterial, kind: MicroKind, tile = 0.5, normalScale = 0.6): () => void {
  const maps = microMaps(kind);
  const n = maps.normal.clone();
  n.repeat.set(1 / tile, 1 / tile);
  n.needsUpdate = true;
  material.normalMap = n;
  material.normalScale.setScalar(normalScale);
  material.needsUpdate = true;
  return () => {
    n.dispose();
    releaseMicro(kind);
  };
}

/** Small adapter for components that collect disposables. */
export function surfaceKit(d: { add: <T extends { dispose: () => void }>(x: T) => T }) {
  return {
    fromMap: (m: THREE.MeshStandardMaterial, o?: SurfaceOptions) => addSurfaceFromMap(m, o).forEach((t) => d.add(t)),
    micro: (m: THREE.MeshStandardMaterial, kind: MicroKind, tile?: number, scale?: number) => d.add({ dispose: addMicro(m, kind, tile, scale) }),
  };
}
