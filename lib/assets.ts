"use client";

import * as THREE from "three";
import { cine } from "@/lib/config/cinematics";
import { allLayers, type LayerDef } from "@/lib/config/scenes";
import { loadAvatarLibrary, type AvatarLibrary } from "@/lib/avatarLibrary";
import { paintCard, paintLeafAtlas } from "@/lib/placeholders/misc";
import { paintOfficeLayer } from "@/lib/placeholders/office";
import { paintStreetLayer } from "@/lib/placeholders/street";
import { useStore } from "@/lib/store";
import { withBase } from "@/lib/basePath";

/**
 * Asset manifest. Every asset has a documented path in /public; if the file exists it is used,
 * otherwise a generated placeholder stands in. Dropping real files in needs no code change.
 *
 *  Layers:   /public/scenes/<scene>/<name>.(webp|avif|png)   (see lib/config/scenes.ts for sizes)
 *  Cards:    /public/cards/01.webp … NN.webp                 (work thumbnails, 3:2, ~768×512)
 *  Leaf:     /public/textures/leaves.webp                     (2×2 atlas of leaves, 512×512)
 *  Avatar:   /public/avatar/manifest.json + /public/avatar/<clip>/0001.webp …
 *  Preloader:/public/preloader.mp4
 */

export const ASSET_PATHS = {
  layer: (d: LayerDef, ext: string) => `/scenes/${d.scene}/${d.name}.${ext}`,
  card: (i: number, ext: string) => `/cards/${String(i + 1).padStart(2, "0")}.${ext}`,
  leaves: (ext: string) => `/textures/leaves.${ext}`,
  preloader: "/preloader.mp4",
  avatarManifest: "/avatar/manifest.json",
};

const IMAGE_EXTS = ["webp", "avif", "png", "jpg"];

let indexPromise: Promise<Set<string>> | null = null;

/** Which real files exist in /public (public/asset-index.json, written by scripts/asset-index.mjs). */
export function fetchAssetIndex(): Promise<Set<string>> {
  if (!indexPromise) {
    indexPromise = fetch(withBase("/asset-index.json"), { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ files: string[] }>) : { files: [] }))
      .then((j) => new Set(j.files))
      .catch(() => new Set<string>());
  }
  return indexPromise;
}

function findReal(index: Set<string>, make: (ext: string) => string): string | null {
  for (const ext of IMAGE_EXTS) {
    const p = make(ext);
    if (index.has(p)) return p;
  }
  return null;
}

export async function preloaderVideoUrl(): Promise<string | null> {
  const index = await fetchAssetIndex();
  return index.has(ASSET_PATHS.preloader) ? ASSET_PATHS.preloader : null;
}

const nextFrame = () => new Promise<void>((r) => setTimeout(r, 0));

function configure(tex: THREE.Texture, mipmaps = true): THREE.Texture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = mipmaps;
  tex.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const textureLoader = new THREE.TextureLoader();

function loadUrl(url: string): Promise<THREE.Texture> {
  return textureLoader.loadAsync(url).then((t) => configure(t));
}

function canvasTexture(canvas: HTMLCanvasElement): THREE.Texture {
  return configure(new THREE.CanvasTexture(canvas));
}

export interface LoadedAssets {
  layers: Map<string, THREE.Texture>;
  cards: THREE.Texture[];
  leaves: THREE.Texture;
  avatar: AvatarLibrary;
  sources: Record<string, "real" | "placeholder">;
  dispose: () => void;
}

export const layerKey = (d: LayerDef): string => `${d.scene}/${d.name}`;

/** Loads (or paints) every asset needed by sections 0–2, reporting weighted progress. */
export async function loadAllAssets(isMobile: boolean): Promise<LoadedAssets> {
  const st = useStore.getState();
  const layers = allLayers.filter((d) => !isMobile || d.mobile);
  st.addTask("index", 1);
  layers.forEach((d) => st.addTask(`layer:${layerKey(d)}`, 2));
  st.addTask("cards", 2);
  st.addTask("leaves", 1);
  st.addTask("avatar", 6);

  const index = await fetchAssetIndex();
  st.progressTask("index", 1);
  const sources: Record<string, "real" | "placeholder"> = {};

  const layerMap = new Map<string, THREE.Texture>();
  for (const d of layers) {
    const real = findReal(index, (ext) => ASSET_PATHS.layer(d, ext));
    const key = layerKey(d);
    if (real) {
      layerMap.set(key, await loadUrl(real));
      sources[key] = "real";
    } else {
      layerMap.set(key, canvasTexture(d.scene === "street" ? paintStreetLayer(d.name, d.px[0], d.px[1]) : paintOfficeLayer(d.name, d.px[0], d.px[1])));
      sources[key] = "placeholder";
      await nextFrame();
    }
    useStore.getState().progressTask(`layer:${key}`, 1);
  }

  const cards: THREE.Texture[] = [];
  for (let i = 0; i < cine.ring.count; i++) {
    const real = findReal(index, (ext) => ASSET_PATHS.card(i, ext));
    cards.push(real ? await loadUrl(real) : canvasTexture(paintCard(i, 384, 256)));
    useStore.getState().progressTask("cards", (i + 1) / cine.ring.count);
  }
  sources.cards = findReal(index, (ext) => ASSET_PATHS.card(0, ext)) ? "real" : "placeholder";

  const leafReal = findReal(index, ASSET_PATHS.leaves);
  const leaves = leafReal ? await loadUrl(leafReal) : canvasTexture(paintLeafAtlas(256));
  sources.leaves = leafReal ? "real" : "placeholder";
  useStore.getState().progressTask("leaves", 1);

  const avatar = await loadAvatarLibrary(index, isMobile, (p) => useStore.getState().progressTask("avatar", p));
  sources.avatar = avatar.source;
  useStore.getState().progressTask("avatar", 1);

  return {
    layers: layerMap,
    cards,
    leaves,
    avatar,
    sources,
    dispose: () => {
      layerMap.forEach((t) => t.dispose());
      cards.forEach((t) => t.dispose());
      leaves.dispose();
      avatar.dispose();
    },
  };
}
