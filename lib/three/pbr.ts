"use client";

import * as THREE from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { fetchAssetIndex } from "@/lib/assets";

/**
 * Photo-scanned PBR texture sets in /public/textures/pbr/<slot>/{color,normal,roughness}.jpg
 * (CC0, Poly Haven; see CREDITS.md there). If a set is missing, the procedural surface stays.
 *
 * Scenery is built from scaled unit boxes, so UV mapping would stretch the photos. Static scenery
 * therefore uses world-space triplanar mapping (colour, roughness and normal, with a whiteout normal
 * blend); things that move, like the character, use regular UVs.
 */

/** Real-world size in metres of one texture repeat. */
export const PBR_SLOTS = {
  paving: 1.8,
  asphalt: 3,
  stucco: 2.23,
  wall: 2,
  floor: 1.7,
  concrete: 3,
  deskwood: 1.5,
  denim: 0.1,
} as const;
export type PbrSlot = keyof typeof PBR_SLOTS;

export interface PbrSet {
  color: THREE.Texture;
  normal: THREE.Texture;
  roughness: THREE.Texture;
}

const loader = new THREE.TextureLoader();
const cache = new Map<PbrSlot, Promise<PbrSet | null>>();

function load(url: string, srgb: boolean): Promise<THREE.Texture> {
  return new Promise((resolve, reject) =>
    loader.load(
      url,
      (t) => {
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        resolve(t);
      },
      undefined,
      reject,
    ),
  );
}

/** Loads (once) a texture set, or resolves null when its files are not in /public. */
export function loadPbr(slot: PbrSlot): Promise<PbrSet | null> {
  let p = cache.get(slot);
  if (!p) {
    const base = `/textures/pbr/${slot}`;
    p = fetchAssetIndex().then(async (index) => {
      if (!index.has(`${base}/color.jpg`)) return null;
      try {
        const [color, normal, roughness] = await Promise.all([load(`${base}/color.jpg`, true), load(`${base}/normal.jpg`, false), load(`${base}/roughness.jpg`, false)]);
        return { color, normal, roughness };
      } catch (err) {
        console.warn(`PBR set "${slot}" failed to load; keeping the procedural surface.`, err);
        return null;
      }
    });
    cache.set(slot, p);
  }
  return p;
}

const triVertex = /* glsl */ `
varying vec3 vTriPos;
varying vec3 vTriNormal;`;

const triFragment = /* glsl */ `
uniform sampler2D triMap;
uniform sampler2D triNormal;
uniform sampler2D triRough;
uniform float triScale;
uniform vec3 triTint;
uniform float triNormalScale;
uniform float triRoughMul;
varying vec3 vTriPos;
varying vec3 vTriNormal;
vec3 triWeights(vec3 n){ vec3 w = pow(abs(n), vec3(6.0)); return w / (w.x + w.y + w.z); }`;

export interface TriplanarOptions {
  /** Metres per repeat (defaults to the slot's real size). */
  scale?: number;
  /** Multiplies the photo colour (e.g. a building's paint colour). */
  tint?: THREE.ColorRepresentation;
  normalScale?: number;
  roughness?: number;
}

/**
 * Turns a MeshStandardMaterial into a world-space triplanar PBR material once the set has loaded.
 * Any procedural map, normal map and roughness map on it are replaced.
 */
export function applyTriplanar(material: THREE.MeshStandardMaterial, slot: PbrSlot, opts: TriplanarOptions = {}): void {
  loadPbr(slot).then((set) => {
    if (!set) return;
    const tint = new THREE.Color(opts.tint ?? "#ffffff");
    material.map = null;
    material.normalMap = null;
    material.roughnessMap = null;
    material.color.set("#ffffff");
    material.roughness = 1;
    const prev = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      prev?.call(material, shader, renderer);
      shader.uniforms.triMap = { value: set.color };
      shader.uniforms.triNormal = { value: set.normal };
      shader.uniforms.triRough = { value: set.roughness };
      shader.uniforms.triScale = { value: opts.scale ?? PBR_SLOTS[slot] };
      shader.uniforms.triTint = { value: tint };
      shader.uniforms.triNormalScale = { value: opts.normalScale ?? 1 };
      shader.uniforms.triRoughMul = { value: opts.roughness ?? 1 };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${triVertex}`)
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
          vTriPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vTriNormal = normalize(mat3(modelMatrix) * objectNormal);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${triFragment}`)
        .replace(
          "#include <map_fragment>",
          `vec3 triW = triWeights(vTriNormal);
          vec3 triP = vTriPos / triScale;
          vec4 triC = texture2D(triMap, triP.zy) * triW.x + texture2D(triMap, triP.xz) * triW.y + texture2D(triMap, triP.xy) * triW.z;
          diffuseColor.rgb *= triC.rgb * triTint;`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `float roughnessFactor = roughness * triRoughMul * (
            texture2D(triRough, triP.zy).g * triW.x + texture2D(triRough, triP.xz).g * triW.y + texture2D(triRough, triP.xy).g * triW.z);`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `{
            // Whiteout-blended triplanar normal mapping (world space), then into view space.
            vec3 wn = normalize(vTriNormal);
            vec3 nX = texture2D(triNormal, triP.zy).xyz * 2.0 - 1.0;
            vec3 nY = texture2D(triNormal, triP.xz).xyz * 2.0 - 1.0;
            vec3 nZ = texture2D(triNormal, triP.xy).xyz * 2.0 - 1.0;
            nX.xy *= triNormalScale; nY.xy *= triNormalScale; nZ.xy *= triNormalScale;
            nX = vec3(nX.xy + wn.zy, abs(nX.z) * wn.x);
            nY = vec3(nY.xy + wn.xz, abs(nY.z) * wn.y);
            nZ = vec3(nZ.xy + wn.xy, abs(nZ.z) * wn.z);
            vec3 worldN = normalize(nX.zyx * triW.x + nY.xzy * triW.y + nZ.xyz * triW.z);
            normal = normalize((viewMatrix * vec4(worldN, 0.0)).xyz) * faceDirection;
          }`,
        );
    };
    material.customProgramCacheKey = () => `triplanar|${prev ? prev.toString().length : 0}`;
    material.needsUpdate = true;
  });
}

/** Regular UV-mapped PBR (for moving meshes such as the character's clothes). */
export function applyUvPbr(material: THREE.MeshStandardMaterial, slot: PbrSlot, repeat: [number, number], tint?: THREE.ColorRepresentation, normalScale = 1): void {
  loadPbr(slot).then((set) => {
    if (!set) return;
    const own = (t: THREE.Texture) => {
      const c = t.clone();
      c.repeat.set(repeat[0], repeat[1]);
      c.needsUpdate = true;
      return c;
    };
    material.map = own(set.color);
    material.normalMap = own(set.normal);
    material.normalScale.setScalar(normalScale);
    material.roughnessMap = own(set.roughness);
    material.roughness = 1;
    if (tint) material.color.set(tint);
    material.needsUpdate = true;
  });
}

/* ------------------------------------------------------------------ */
/* HDRI: aligned to the scene's sun, with the HDRI's own sun removed.   */
/* ------------------------------------------------------------------ */

export const HDRI_URL = "/hdri/environment.hdr";

/**
 * Loads the equirectangular HDRI, rotates it about the vertical axis so its brightest point (the
 * photographed sun) lines up with the scene's sun direction, and clamps that hotspot: the
 * directional light already provides the sun and its shadows, so the HDRI contributes sky, bounce
 * and reflections only (no double sun, no fireflies).
 */
export async function loadAlignedHdri(sunDir: THREE.Vector3, skyTarget = 0.45): Promise<THREE.DataTexture> {
  const loader = new HDRLoader();
  loader.setDataType(THREE.FloatType);
  const src = await loader.loadAsync(HDRI_URL);
  const { width: w, height: h, data } = src.image as { width: number; height: number; data: Float32Array };
  const ch = data.length / (w * h);
  // Brightest texel (upper hemisphere only).
  let best = 0;
  let bestX = 0;
  for (let y = 0; y < h / 2; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * ch;
      const l = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
      if (l > best) {
        best = l;
        bestX = x;
      }
    }
  }
  // three's equirect lookup: u = atan(dir.z, dir.x) / 2π + 0.5 (image rows are flipped, columns are not).
  // Photographed HDRIs are calibrated to a real sun (~10^5 × the sky). Our directional sun is much
  // weaker, so normalise: scale the map until the sky (sun removed) averages skyTarget.
  let skySum = 0;
  let skyW = 0;
  const roughCap = best * 1e-3;
  for (let y = 0; y < h / 2; y++) {
    const wgt = Math.cos(((y + 0.5) / h - 0.5) * Math.PI);
    for (let x = 0; x < w; x += 4) {
      const i = (y * w + x) * ch;
      const l = Math.min(roughCap, data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722);
      skySum += l * wgt;
      skyW += wgt;
    }
  }
  const gain = skyTarget / Math.max(1e-4, skySum / skyW);
  const hotspotCap = skyTarget * 8;
  const target = Math.atan2(sunDir.z, sunDir.x) / (Math.PI * 2) + 0.5;
  const source = (bestX + 0.5) / w;
  const shift = Math.round((target - source) * w);
  const out = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = (((x - shift) % w) + w) % w;
      const i = (y * w + sx) * ch;
      let r = data[i] * gain;
      let g = data[i + 1] * gain;
      let b = data[i + 2] * gain;
      const l = r * 0.2126 + g * 0.7152 + b * 0.0722;
      if (l > hotspotCap) {
        const k = hotspotCap / l;
        r *= k;
        g *= k;
        b *= k;
      }
      const o = (y * w + x) * 4;
      out[o] = r;
      out[o + 1] = g;
      out[o + 2] = b;
      out[o + 3] = 1;
    }
  }
  src.dispose();
  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.flipY = (src as THREE.DataTexture).flipY;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}
