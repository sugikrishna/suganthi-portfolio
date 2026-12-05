import * as THREE from "three";
import { applyUvPbr } from "@/lib/three/pbr";
import { addMicro } from "@/lib/three/surface";
import { cine } from "@/lib/config/cinematics";
import { lerp, smoothstep } from "@/lib/math";
import type { Rig, RigInput } from "@/lib/three/rig";

/**
 * Temporary stand-in character, built from primitives in the avatar's outfit (black cap, clear
 * glasses, shoulder-length dark hair, butter-yellow hoodie, black cargos, black high-tops) and
 * animated procedurally. It is replaced automatically by /public/models/avatar.glb when present.
 */

const PALETTE = {
  skin: "#E2AA87",
  hoodie: "#F3E59C",
  hoodieShade: "#E6D47F",
  pants: "#1D1D20",
  shoe: "#141414",
  sole: "#F2EFE8",
  cap: "#141414",
  hair: "#2E211B",
  frame: "#C3C7CA",
  eyeWhite: "#F7F3EE",
  iris: "#3B2416",
  lips: "#B9605D",
  watch: "#111111",
  string: "#EDE3B8",
};

// Pose channels.
const enum Ch {
  HipsY, HipsZ, HipsX, HipsYaw, HipsRoll, SpineX, SpineZ, ChestX, ChestY, NeckX, HeadX, HeadY, HeadZ,
  LShX, LShZ, LElX, LElZ, RShX, RShZ, RElX, RElZ,
  LThX, LThZ, LKnX, LAnX, RThX, RThZ, RKnX, RAnX,
  LWrX, RWrX, RWrZ, Count,
}

type Pose = Float32Array;
const pose = (): Pose => new Float32Array(Ch.Count);

function idlePose(t: number, out: Pose): Pose {
  out.fill(0);
  out[Ch.SpineX] = 0.02;
  out[Ch.ChestX] = 0.015 * Math.sin(t * 1.7);
  out[Ch.HipsRoll] = 0.018 * Math.sin(t * 0.45);
  out[Ch.SpineZ] = -0.012 * Math.sin(t * 0.45);
  out[Ch.LShZ] = 0.1;
  out[Ch.RShZ] = -0.1;
  out[Ch.LShX] = 0.04;
  out[Ch.RShX] = 0.04;
  out[Ch.LElX] = -0.15;
  out[Ch.RElX] = -0.15;
  out[Ch.HeadX] = 0.02 * Math.sin(t * 0.6);
  out[Ch.HeadY] = 0.03 * Math.sin(t * 0.37);
  out[Ch.LThZ] = 0.03;
  out[Ch.RThZ] = -0.03;
  return out;
}

function walkPose(phase: number, out: Pose): Pose {
  out.fill(0);
  const f = phase * Math.PI * 2;
  const s = Math.sin(f);
  const c = Math.cos(f);
  out[Ch.LThX] = -0.42 * s;
  out[Ch.RThX] = 0.42 * s;
  out[Ch.LKnX] = 0.08 + 0.78 * Math.pow(Math.max(0, c), 1.4);
  out[Ch.RKnX] = 0.08 + 0.78 * Math.pow(Math.max(0, -c), 1.4);
  out[Ch.LAnX] = 0.5 * Math.max(0, -s) * Math.max(0, c) - 0.12 * Math.max(0, s);
  out[Ch.RAnX] = 0.5 * Math.max(0, s) * Math.max(0, -c) - 0.12 * Math.max(0, -s);
  out[Ch.LThZ] = 0.02;
  out[Ch.RThZ] = -0.02;
  out[Ch.HipsY] = -0.028 * Math.abs(s);
  out[Ch.HipsYaw] = 0.07 * s;
  out[Ch.ChestY] = -0.09 * s;
  out[Ch.HipsRoll] = 0.02 * c;
  out[Ch.SpineX] = 0.05;
  out[Ch.HeadX] = -0.03;
  out[Ch.LShX] = 0.32 * s;
  out[Ch.RShX] = -0.32 * s;
  out[Ch.LShZ] = 0.08;
  out[Ch.RShZ] = -0.08;
  out[Ch.LElX] = -0.2 - 0.18 * Math.max(0, -s);
  out[Ch.RElX] = -0.2 - 0.18 * Math.max(0, s);
  return out;
}

function wavePose(waveT: number, duration: number, t: number, out: Pose): Pose {
  idlePose(t, out);
  const u = waveT / Math.max(0.01, duration);
  const r = smoothstep(0, 0.2, u) * (1 - smoothstep(0.8, 1, u));
  const wag = Math.sin(waveT * Math.PI * 2 * 2.1) * smoothstep(0.15, 0.3, u) * (1 - smoothstep(0.75, 0.85, u));
  out[Ch.RShZ] = lerp(-0.1, -2.05, r);
  out[Ch.RShX] = lerp(0.04, -0.3, r);
  out[Ch.RElZ] = lerp(0, -1.0, r) + 0.38 * wag * r;
  out[Ch.RElX] = lerp(-0.15, -0.3, r);
  out[Ch.RWrZ] = 0.15 * wag * r;
  out[Ch.HeadZ] = 0.07 * r;
  out[Ch.ChestY] = 0.06 * r;
  out[Ch.SpineZ] = 0.03 * r;
  return out;
}

function sitPose(sit: number, t: number, out: Pose): Pose {
  idlePose(t, out);
  const k = smoothstep(0, 1, sit);
  const mid = Math.sin(Math.PI * k);
  const C = cine.scene3d.character;
  out[Ch.HipsY] = (C.seatHeight + 0.06 - HIPS_Y) * k;
  out[Ch.HipsZ] = -C.sitBackMeters * k;
  out[Ch.LThX] = -1.5 * k;
  out[Ch.RThX] = -1.5 * k;
  out[Ch.LKnX] = 1.5 * k;
  out[Ch.RKnX] = 1.5 * k;
  out[Ch.LThZ] = 0.03 + 0.06 * k;
  out[Ch.RThZ] = -0.03 - 0.06 * k;
  out[Ch.SpineX] = 0.02 + 0.35 * mid + 0.08 * k;
  out[Ch.HeadX] = -0.15 * mid;
  out[Ch.LShX] = -0.35 * mid;
  out[Ch.RShX] = -0.35 * mid;
  out[Ch.LElX] = -0.3;
  out[Ch.RElX] = -0.3;
  return out;
}

function typePose(t: number, out: Pose): Pose {
  sitPose(1, t, out);
  out[Ch.SpineX] = 0.2;
  out[Ch.ChestX] = 0.04;
  out[Ch.HeadX] = 0.14 + 0.03 * Math.sin(t * 0.7);
  out[Ch.HeadY] = 0.05 * Math.sin(t * 0.31);
  out[Ch.LShX] = -0.75;
  out[Ch.RShX] = -0.75;
  out[Ch.LShZ] = 0.2;
  out[Ch.RShZ] = -0.2;
  out[Ch.LElX] = -0.95;
  out[Ch.RElX] = -0.95;
  out[Ch.LWrX] = 0.1 * Math.sin(t * 13);
  out[Ch.RWrX] = 0.1 * Math.sin(t * 15.7 + 1.3);
  return out;
}

const HIPS_Y = 0.93;

export function createStandIn(): Rig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const mat = (color: string, opts: THREE.MeshPhysicalMaterialParameters = {}): THREE.MeshPhysicalMaterial => {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.75, ...opts });
    materials.push(m);
    return m;
  };
  const M = {
    // Skin: soft specular lobe plus a reddish sheen standing in for subsurface scattering.
    skin: mat(PALETTE.skin, { roughness: 0.48, specularIntensity: 0.45, sheen: 0.6, sheenColor: new THREE.Color("#FF8A6E"), sheenRoughness: 0.55, clearcoat: 0.08, clearcoatRoughness: 0.5 }),
    hoodie: mat(PALETTE.hoodie, { roughness: 0.92, sheen: 1, sheenColor: new THREE.Color("#FFF7D2"), sheenRoughness: 0.75 }),
    hoodieShade: mat(PALETTE.hoodieShade, { roughness: 0.95, sheen: 0.8, sheenColor: new THREE.Color("#FFF2C0") }),
    pants: mat(PALETTE.pants, { roughness: 0.88, sheen: 0.5, sheenColor: new THREE.Color("#5A5A66"), sheenRoughness: 0.8 }),
    shoe: mat(PALETTE.shoe, { roughness: 0.55 }),
    sole: mat(PALETTE.sole, { roughness: 0.7 }),
    cap: mat(PALETTE.cap, { roughness: 0.85, sheen: 0.4, sheenColor: new THREE.Color("#444444") }),
    hair: mat(PALETTE.hair, { roughness: 0.45, sheen: 0.8, sheenColor: new THREE.Color("#7A5A44"), sheenRoughness: 0.4 }),
    frame: mat(PALETTE.frame, { roughness: 0.15, transparent: true, opacity: 0.75, clearcoat: 1 }),
    eyeWhite: mat(PALETTE.eyeWhite, { roughness: 0.2, clearcoat: 1 }),
    iris: mat(PALETTE.iris, { roughness: 0.1, clearcoat: 1 }),
    lips: mat(PALETTE.lips, { roughness: 0.45 }),
    dark: mat("#1A1210", { roughness: 0.6 }),
    watch: mat(PALETTE.watch, { roughness: 0.3, metalness: 0.2 }),
    string: mat(PALETTE.string, { roughness: 0.8 }),
    metal: mat("#B9BDC1", { roughness: 0.25, metalness: 0.9 }),
  };
  const geo = <G extends THREE.BufferGeometry>(g: G): G => {
    geometries.push(g);
    return g;
  };
  // Fabric weave, skin pores and leather grain (tileable normal maps), plus smooth silhouettes.
  const cleanups: (() => void)[] = [
    addMicro(M.hoodie, "knit", 0.05, 0.55),
    addMicro(M.hoodieShade, "knit", 0.05, 0.55),
    addMicro(M.cap, "knit", 0.04, 0.4),
    addMicro(M.skin, "skin", 0.05, 0.25),
    addMicro(M.shoe, "leather", 0.06, 0.5),
    addMicro(M.sole, "concrete", 0.06, 0.3),
  ];
  // Scanned denim on the black cargos (UV mapped: it moves with the legs). Falls back to micro-detail.
  cleanups.push(addMicro(M.pants, "denim", 0.08, 0.5));
  applyUvPbr(M.pants, "denim", [3, 6], "#3A3C44", 0.8);
  const capsule = (r: number, len: number) => geo(new THREE.CapsuleGeometry(r, len, 10, 28));
  const sphere = (r: number, ws = 40, hs = 28) => geo(new THREE.SphereGeometry(r, ws, hs));
  const box = (w: number, h: number, d: number) => geo(new THREE.BoxGeometry(w, h, d));

  function part(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number], r: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1], shadow = true): THREE.Mesh {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(...p);
    mesh.rotation.set(...r);
    mesh.scale.set(...s);
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    parent.add(mesh);
    return mesh;
  }
  const joint = (parent: THREE.Object3D, p: [number, number, number], name: string): THREE.Group => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(...p);
    parent.add(g);
    return g;
  };

  const root = new THREE.Group();
  root.name = "StandIn";
  const hips = joint(root, [0, HIPS_Y, 0], "hips");
  const spine = joint(hips, [0, 0.07, 0], "spine");
  const chest = joint(spine, [0, 0.19, 0], "chest");
  const neck = joint(chest, [0, 0.24, 0], "neck");
  const head = joint(neck, [0, 0.07, 0], "head");
  const lSh = joint(chest, [0.18, 0.2, 0], "lShoulder");
  const rSh = joint(chest, [-0.18, 0.2, 0], "rShoulder");
  const lEl = joint(lSh, [0, -0.27, 0], "lElbow");
  const rEl = joint(rSh, [0, -0.27, 0], "rElbow");
  const lWr = joint(lEl, [0, -0.25, 0], "lWrist");
  const rWr = joint(rEl, [0, -0.25, 0], "rWrist");
  const lTh = joint(hips, [0.09, -0.04, 0], "lThigh");
  const rTh = joint(hips, [-0.09, -0.04, 0], "rThigh");
  const lKn = joint(lTh, [0, -0.42, 0], "lKnee");
  const rKn = joint(rTh, [0, -0.42, 0], "rKnee");
  const lAn = joint(lKn, [0, -0.4, 0], "lAnkle");
  const rAn = joint(rKn, [0, -0.4, 0], "rAnkle");

  // Pelvis + loose hoodie.
  part(hips, capsule(0.14, 0.06), M.pants, [0, -0.02, 0], [0, 0, Math.PI / 2], [1, 1.12, 0.85]);
  part(spine, capsule(0.172, 0.12), M.hoodie, [0, 0.03, 0], [0, 0, 0], [1.12, 1, 0.8]);
  part(spine, geo(new THREE.TorusGeometry(0.168, 0.022, 8, 28)), M.hoodieShade, [0, -0.08, 0], [Math.PI / 2, 0, 0], [1.12, 0.8, 1]);
  part(spine, box(0.2, 0.11, 0.02), M.hoodieShade, [0, 0.0, 0.135], [0.08, 0, 0]);
  part(chest, capsule(0.175, 0.22), M.hoodie, [0, 0.07, 0], [0, 0, 0], [1.14, 1, 0.78]);
  part(chest, geo(new THREE.TorusGeometry(0.075, 0.042, 10, 24)), M.hoodie, [0, 0.235, -0.035], [Math.PI / 2.4, 0, 0], [1.15, 1, 1]);
  for (const x of [-0.035, 0.035]) {
    part(chest, geo(new THREE.CylinderGeometry(0.004, 0.004, 0.16, 6)), M.string, [x, 0.12, 0.135], [0.12, 0, 0]);
    part(chest, geo(new THREE.CylinderGeometry(0.006, 0.006, 0.02, 6)), M.metal, [x, 0.035, 0.145]);
  }
  part(neck, geo(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 12)), M.skin, [0, 0.0, 0]);

  // Head.
  const face = part(head, sphere(0.1, 28, 20), M.skin, [0, 0.1, 0.005], [0, 0, 0], [0.92, 1.08, 0.98]);
  face.receiveShadow = false;
  const H = new THREE.Group();
  H.position.set(0, 0.1, 0);
  head.add(H);
  part(H, sphere(0.106, 24, 18), M.hair, [0, 0.012, -0.016], [0, 0, 0], [0.98, 1.06, 1]);
  part(H, capsule(0.1, 0.14), M.hair, [0, -0.12, -0.04], [0.12, 0, 0], [1.08, 1, 0.62]);
  for (const x of [-0.083, 0.083]) part(H, capsule(0.026, 0.17), M.hair, [x, -0.09, 0.03], [0.05, 0, x > 0 ? -0.08 : 0.08], [1, 1, 0.7]);
  part(H, capsule(0.03, 0.12), M.hair, [0.015, 0.06, 0.078], [0.4, 0, Math.PI / 2 + 0.25], [1, 1, 0.55]);
  // Cap.
  part(H, geo(new THREE.SphereGeometry(0.112, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.52)), M.cap, [0, 0.022, -0.006], [-0.08, 0, 0], [1.02, 0.92, 1.05]);
  part(H, geo(new THREE.CylinderGeometry(0.085, 0.085, 0.008, 26, 1, false, -Math.PI / 2, Math.PI)), M.cap, [0, 0.05, 0.075], [0.18, 0, 0], [1.05, 1, 1.15]);
  part(H, sphere(0.009, 8, 6), M.cap, [0, 0.122, -0.02]);
  // Eyes (rotate with the look target), lids, brows, glasses, nose, mouth, mole.
  const eyes: THREE.Group[] = [];
  const lids: THREE.Mesh[] = [];
  for (const x of [-0.034, 0.034]) {
    const eye = joint(H, [x, 0.006, 0.08], "eye");
    part(eye, sphere(0.017, 16, 12), M.eyeWhite, [0, 0, 0], [0, 0, 0], [1, 1, 1], false);
    part(eye, sphere(0.0095, 12, 10), M.iris, [0, 0, 0.0115], [0, 0, 0], [1, 1, 0.6], false);
    eyes.push(eye);
    lids.push(part(H, sphere(0.0188, 16, 10), M.skin, [x, 0.016, 0.081], [0, 0, 0], [1.02, 0.15, 1.02], false));
    part(H, box(0.03, 0.005, 0.008), M.dark, [x, 0.04, 0.094], [0, 0, x > 0 ? -0.12 : 0.12], [1, 1, 1], false);
    part(H, geo(new THREE.TorusGeometry(0.026, 0.0035, 6, 28)), M.frame, [x * 1.08, 0.006, 0.1], [0, 0, 0], [1.15, 0.92, 1], false);
    part(H, box(0.004, 0.004, 0.1), M.frame, [x > 0 ? 0.095 : -0.095, 0.012, 0.05], [0, 0, 0], [1, 1, 1], false);
  }
  part(H, box(0.018, 0.004, 0.004), M.frame, [0, 0.012, 0.1], [0, 0, 0], [1, 1, 1], false);
  part(H, sphere(0.014, 10, 8), M.skin, [0, -0.022, 0.097], [0, 0, 0], [0.7, 0.9, 0.7], false);
  const mouth = part(H, geo(new THREE.TorusGeometry(0.017, 0.0032, 6, 18, Math.PI)), M.lips, [0, -0.052, 0.091], [0, 0, Math.PI], [1, 0.35, 1], false);
  part(H, sphere(0.0028, 6, 6), M.dark, [-0.045, -0.026, 0.087], [0, 0, 0], [1, 1, 1], false);
  for (const x of [-0.097, 0.097]) part(H, sphere(0.016, 10, 8), M.skin, [x, -0.005, 0.0], [0, 0, 0], [0.5, 1, 0.8], false);

  // Arms: loose sleeves, ribbed cuffs, hands, watch on the left wrist.
  for (const [sh, el, wr, side] of [
    [lSh, lEl, lWr, 1],
    [rSh, rEl, rWr, -1],
  ] as const) {
    part(sh, sphere(0.075), M.hoodie, [0, 0, 0], [0, 0, 0], [1, 0.9, 0.9]);
    part(sh, capsule(0.068, 0.16), M.hoodie, [0, -0.135, 0]);
    part(el, capsule(0.06, 0.15), M.hoodie, [0, -0.11, 0]);
    part(el, geo(new THREE.CylinderGeometry(0.047, 0.05, 0.05, 14)), M.hoodieShade, [0, -0.22, 0]);
    part(wr, capsule(0.03, 0.05), M.skin, [0, -0.045, 0.005], [0, 0, 0], [1.05, 1, 0.55]);
    part(wr, capsule(0.012, 0.03), M.skin, [side * 0.026, -0.03, 0.015], [0.3, 0, side * 0.5]);
    if (side > 0) part(el, geo(new THREE.CylinderGeometry(0.041, 0.041, 0.022, 14)), M.watch, [0, -0.245, 0]);
  }
  // Legs: wide cargos with side pockets, bunched hems, black high-tops with white soles.
  for (const [th, kn, an, side] of [
    [lTh, lKn, lAn, 1],
    [rTh, rKn, rAn, -1],
  ] as const) {
    part(th, capsule(0.09, 0.3), M.pants, [0, -0.21, 0]);
    part(th, box(0.03, 0.13, 0.11), M.pants, [side * 0.088, -0.26, 0.0]);
    part(kn, capsule(0.085, 0.3), M.pants, [0, -0.2, 0], [0, 0, 0], [1, 1, 1.05]);
    part(kn, box(0.025, 0.1, 0.09), M.pants, [side * 0.083, -0.16, 0]);
    part(kn, geo(new THREE.TorusGeometry(0.075, 0.022, 8, 20)), M.pants, [0, -0.34, 0], [Math.PI / 2, 0, 0]);
    part(an, geo(new THREE.CylinderGeometry(0.052, 0.058, 0.1, 16)), M.shoe, [0, 0.0, 0.0]);
    part(an, capsule(0.048, 0.13), M.shoe, [0, -0.035, 0.055], [Math.PI / 2, 0, 0], [1, 1, 0.85]);
    part(an, box(0.105, 0.022, 0.27), M.sole, [0, -0.064, 0.045]);
    part(an, sphere(0.04, 12, 8), M.sole, [0, -0.045, 0.15], [0, 0, 0], [1.2, 0.55, 0.8]);
    for (let i = 0; i < 3; i++) part(an, box(0.05, 0.005, 0.01), M.sole, [0, -0.005 + i * 0.0, 0.03 + i * 0.03], [0.5, 0, 0], [1, 1, 1], false);
  }

  const joints = { hips, spine, chest, neck, head, lSh, rSh, lEl, rEl, lWr, rWr, lTh, rTh, lKn, rKn, lAn, rAn };
  const scratch = pose();
  const acc = pose();

  function apply(p: Pose): void {
    joints.hips.position.set(0, HIPS_Y + p[Ch.HipsY], p[Ch.HipsZ]);
    joints.hips.rotation.set(p[Ch.HipsX], p[Ch.HipsYaw], p[Ch.HipsRoll]);
    joints.spine.rotation.set(p[Ch.SpineX], 0, p[Ch.SpineZ]);
    joints.chest.rotation.set(p[Ch.ChestX], p[Ch.ChestY], 0);
    joints.neck.rotation.set(p[Ch.NeckX], 0, 0);
    joints.head.rotation.set(p[Ch.HeadX], p[Ch.HeadY], p[Ch.HeadZ]);
    joints.lSh.rotation.set(p[Ch.LShX], 0, p[Ch.LShZ]);
    joints.rSh.rotation.set(p[Ch.RShX], 0, p[Ch.RShZ]);
    joints.lEl.rotation.set(p[Ch.LElX], 0, p[Ch.LElZ]);
    joints.rEl.rotation.set(p[Ch.RElX], 0, p[Ch.RElZ]);
    joints.lWr.rotation.set(p[Ch.LWrX], 0, 0);
    joints.rWr.rotation.set(p[Ch.RWrX], 0, p[Ch.RWrZ]);
    joints.lTh.rotation.set(p[Ch.LThX], 0, p[Ch.LThZ]);
    joints.rTh.rotation.set(p[Ch.RThX], 0, p[Ch.RThZ]);
    joints.lKn.rotation.set(p[Ch.LKnX], 0, 0);
    joints.rKn.rotation.set(p[Ch.RKnX], 0, 0);
    joints.lAn.rotation.set(p[Ch.LAnX], 0, 0);
    joints.rAn.rotation.set(p[Ch.RAnX], 0, 0);
  }

  return {
    object: root,
    source: "stand-in",
    get waveSeconds() {
      return cine.scene3d.intro.waveSeconds;
    },
    get cycleMeters() {
      return cine.scene3d.character.standInCycleMeters;
    },
    headWorld(out) {
      return H.getWorldPosition(out);
    },
    update(input: RigInput) {
      const w = input.weights;
      acc.fill(0);
      const add = (p: Pose, k: number) => {
        if (k <= 0) return;
        for (let i = 0; i < Ch.Count; i++) acc[i] += p[i] * k;
      };
      add(idlePose(input.time, scratch), w.Idle);
      add(walkPose(input.gaitPhase, scratch), w.Walk);
      add(wavePose(Math.max(0, input.waveT), cine.scene3d.intro.waveSeconds, input.time, scratch), w.Wave);
      add(sitPose(input.sit, input.time, scratch), w.Sit);
      add(typePose(input.time, scratch), w.Type);
      // Eyes and head follow the pointer.
      const share = cine.scene3d.character.headShare;
      acc[Ch.HeadY] += input.lookYaw * share;
      acc[Ch.HeadX] -= input.lookPitch * share;
      apply(acc);
      for (const e of eyes) e.rotation.set(-input.lookPitch * (1 - share), input.lookYaw * (1 - share), 0);
      for (const l of lids) {
        l.scale.y = lerp(0.15, 1, input.blink);
        l.position.y = lerp(0.016, 0.004, input.blink);
      }
      mouth.scale.set(lerp(0.85, 1.15, input.smile), lerp(0.25, 0.8, input.smile), 1);
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      cleanups.forEach((f) => f());
    },
  };
}
