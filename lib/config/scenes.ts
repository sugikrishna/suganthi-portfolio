import { cine, type Vec3 } from "@/lib/config/cinematics";

/** Layer layout for the 2.5D painted scenes. Positions are world metres (street) or office-local metres (office). */

export type DepthClass = "sky" | "far" | "mid" | "near" | "foreground";
export type SceneName = "street" | "office";

export interface LayerDef {
  scene: SceneName;
  /** File name without extension: /public/scenes/<scene>/<name>.webp */
  name: string;
  /** Pixel size of the painting (also the recommended size of your real file). */
  px: [number, number];
  /** Size of the plane in metres. */
  size: [number, number];
  /** Bottom-centre of the plane. */
  position: Vec3;
  rotation?: Vec3;
  depth: DepthClass;
  sway?: number;
  renderOrder: number;
  mobile: boolean;
  keyAffect?: number;
  /** Subdivisions for sway / drift. */
  segments?: number;
}

export const FACADE = { width: 18, height: 13.5, left: 2.0 };

/** Doorway hole in facade texture space (0..1, origin top-left). */
export function doorHoleUv(): { x: number; y: number; w: number; h: number } {
  const w = cine.world;
  const left = (w.door[0] - w.doorWidth / 2 - FACADE.left) / FACADE.width;
  return { x: left, y: 1 - w.doorHeight / FACADE.height, w: w.doorWidth / FACADE.width, h: w.doorHeight / FACADE.height };
}

export const streetLayers: LayerDef[] = [
  { scene: "street", name: "sky", px: [2048, 1024], size: [240, 90], position: [0, -20, -110], depth: "sky", renderOrder: 0, mobile: true },
  { scene: "street", name: "farcity", px: [2048, 768], size: [120, 45], position: [-8, -1, -64], depth: "far", renderOrder: 2, mobile: true },
  { scene: "street", name: "midbuildings", px: [2048, 1024], size: [44, 22], position: [-15, 0, -32], depth: "mid", renderOrder: 3, mobile: true },
  { scene: "street", name: "ground", px: [1024, 1792], size: [40, 70], position: [0, 0, 10], rotation: [-90, 0, 0], depth: "near", renderOrder: 1, mobile: true },
  { scene: "street", name: "trees-far", px: [1024, 1280], size: [6.5, 8.1], position: [-4.6, 0, -19], depth: "mid", sway: 0.6, renderOrder: 4, mobile: true, segments: 12 },
  { scene: "street", name: "doorglow", px: [512, 768], size: [2.1, 3.15], position: [cine.world.door[0], 0, cine.world.facadeZ - 0.35], depth: "near", renderOrder: 4, mobile: true },
  { scene: "street", name: "facade", px: [2048, 1536], size: [FACADE.width, FACADE.height], position: [FACADE.left + FACADE.width / 2, 0, cine.world.facadeZ], depth: "near", renderOrder: 5, mobile: true },
  { scene: "street", name: "trees-near", px: [1024, 1280], size: [5.2, 6.5], position: [-3.4, 0, -4.5], depth: "near", sway: 1, renderOrder: 6, mobile: true, segments: 12 },
  { scene: "street", name: "trees-right", px: [1024, 1280], size: [4.6, 5.75], position: [8.2, 0, -6.5], depth: "near", sway: 0.9, renderOrder: 6, mobile: false, segments: 12 },
  { scene: "street", name: "foreground", px: [2048, 768], size: [9.5, 3.6], position: [0.4, -0.6, 3.2], depth: "foreground", sway: 0.7, renderOrder: 12, mobile: false, segments: 12 },
];

export const OFFICE = { width: 12, depth: 12, height: 4.2, centerZ: 1 };

export const officeLayers: LayerDef[] = [
  { scene: "office", name: "view", px: [2048, 1024], size: [44, 22], position: [0, -6, -16], depth: "far", renderOrder: 20, mobile: true },
  { scene: "office", name: "floor", px: [1024, 1024], size: [OFFICE.width, OFFICE.depth], position: [0, 0.01, OFFICE.centerZ + OFFICE.depth / 2], rotation: [-90, 0, 0], depth: "near", renderOrder: 21, mobile: true, keyAffect: 1 },
  { scene: "office", name: "ceiling", px: [1024, 1024], size: [OFFICE.width, OFFICE.depth], position: [0, OFFICE.height, OFFICE.centerZ - OFFICE.depth / 2], rotation: [90, 0, 0], depth: "near", renderOrder: 21, mobile: true, keyAffect: 0.6 },
  { scene: "office", name: "windows", px: [2048, 720], size: [OFFICE.width, OFFICE.height], position: [0, 0, -5], depth: "near", renderOrder: 22, mobile: true, keyAffect: 0.8 },
  { scene: "office", name: "interior-left", px: [2048, 720], size: [OFFICE.depth, OFFICE.height], position: [-OFFICE.width / 2, 0, OFFICE.centerZ], rotation: [0, 90, 0], depth: "near", renderOrder: 22, mobile: true, keyAffect: 1 },
  { scene: "office", name: "interior-right", px: [2048, 720], size: [OFFICE.depth, OFFICE.height], position: [OFFICE.width / 2, 0, OFFICE.centerZ], rotation: [0, -90, 0], depth: "near", renderOrder: 22, mobile: true, keyAffect: 1 },
  { scene: "office", name: "shelves", px: [1024, 896], size: [3.0, 2.62], position: [-4.1, 0, -4.7], depth: "near", renderOrder: 23, mobile: true, keyAffect: 1 },
  { scene: "office", name: "desks", px: [1536, 704], size: [3.9, 1.79], position: [3.3, 0, -2.6], depth: "near", renderOrder: 23, mobile: true, keyAffect: 1 },
  { scene: "office", name: "plants", px: [768, 1024], size: [1.5, 2.0], position: [-2.7, 0, -3.4], depth: "near", sway: 0.25, renderOrder: 23, mobile: true, keyAffect: 1, segments: 10 },
  { scene: "office", name: "foreground", px: [1024, 1024], size: [1.1, 1.1], position: [-1.5, -0.3, 2.3], depth: "foreground", sway: 0.35, renderOrder: 30, mobile: false, keyAffect: 0.7, segments: 10 },
];

export const allLayers: LayerDef[] = [...streetLayers, ...officeLayers];
