import { createNoise3D } from "simplex-noise";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "@/lib/math";
import { shared } from "@/lib/uniforms";

/** Adds a gentle wind sway (height-weighted) to a standard material. */
export function withSway(material: THREE.MeshStandardMaterial, amount: number, baseHeight: number): THREE.MeshStandardMaterial {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec4 swayWorld = modelMatrix * vec4(position, 1.0);
        float swayH = max(0.0, swayWorld.y - ${baseHeight.toFixed(2)});
        float swayP = uTime * 1.1 + swayWorld.x * 0.35 + swayWorld.z * 0.27;
        transformed.x += (sin(swayP) * 0.7 + sin(swayP * 2.3) * 0.3) * ${amount.toFixed(3)} * swayH;
        transformed.z += cos(swayP * 0.8) * ${(amount * 0.6).toFixed(3)} * swayH;`,
      );
  };
  return material;
}

const AUTUMN = ["#E07A3C", "#F2B45B", "#C9562C", "#EE9447", "#B98A3E", "#8E9B4F"].map((c) => new THREE.Color(c));

/** Noise-displaced foliage blob with per-vertex colour variation. */
function blob(radius: number, seed: number, palette: THREE.Color[], detail = 3): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const n3 = createNoise3D(rng(seed));
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const dir = v.clone().normalize();
    const d = n3(dir.x * 1.6, dir.y * 1.6, dir.z * 1.6) * 0.22 + n3(dir.x * 4, dir.y * 4, dir.z * 4) * 0.08;
    v.addScaledVector(dir, d * radius);
    pos.setXYZ(i, v.x, v.y, v.z);
    const k = (n3(v.x * 0.9, v.y * 0.9, v.z * 0.9) * 0.5 + 0.5) * (palette.length - 1);
    const i0 = Math.floor(k);
    c.copy(palette[i0]).lerp(palette[Math.min(palette.length - 1, i0 + 1)], k - i0);
    // Darker underside for depth.
    c.multiplyScalar(0.75 + 0.25 * (dir.y * 0.5 + 0.5));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  g.deleteAttribute("uv");
  return g;
}

/**
 * Thousands of small alpha-tested leaf cards scattered through the canopy volumes. Each card
 * samples one cell of a 2×2 leaf atlas and carries a colour tint; together they give a real
 * broken silhouette, light through gaps and dappled shadows (alpha-tested shadow maps).
 */
function leafCards(seed: number, volumes: { c: THREE.Vector3; r: number }[], count: number, size: number): THREE.BufferGeometry {
  const r = rng(seed);
  const pos = new Float32Array(count * 4 * 3);
  const nrm = new Float32Array(count * 4 * 3);
  const uv = new Float32Array(count * 4 * 2);
  const col = new Float32Array(count * 4 * 3);
  const idx = new Uint32Array(count * 6);
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const corner = new THREE.Vector3();
  const n = new THREE.Vector3();
  const p = new THREE.Vector3();
  const tint = new THREE.Color();
  const c0 = new THREE.Color("#FFFFFF");
  const c1 = new THREE.Color("#F2C29A");
  const c2 = new THREE.Color("#E8E4A6");
  const corners = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ];
  for (let i = 0; i < count; i++) {
    const v = volumes[Math.floor(r() * volumes.length)];
    // Bias toward the outer shell, where real foliage is densest.
    const dir = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize();
    const dist = v.r * (0.55 + 0.45 * Math.sqrt(r()));
    p.copy(v.c).addScaledVector(dir, dist);
    e.set(r() * Math.PI * 2, r() * Math.PI * 2, r() * Math.PI * 2);
    q.setFromEuler(e);
    // Normals point outward from the canopy centre: soft, volumetric shading like real trees.
    n.copy(dir).lerp(new THREE.Vector3(0, 1, 0), 0.25).normalize();
    const s = size * (0.7 + r() * 0.6);
    const cell = Math.floor(r() * 4);
    const cu = (cell % 2) * 0.5;
    const cv = Math.floor(cell / 2) * 0.5;
    const k = r();
    tint.copy(c0).lerp(k < 0.5 ? c1 : c2, Math.abs(k - 0.5) * 2 * 0.8);
    // Inner leaves sit in shade.
    tint.multiplyScalar(0.7 + 0.3 * (dist / v.r));
    for (let j = 0; j < 4; j++) {
      corner.set(corners[j][0] * s, corners[j][1] * s, 0).applyQuaternion(q).add(p);
      const o = (i * 4 + j) * 3;
      pos.set([corner.x, corner.y, corner.z], o);
      nrm.set([n.x, n.y, n.z], o);
      col.set([tint.r, tint.g, tint.b], o);
      uv.set([cu + (corners[j][0] + 0.5) * 0.5, cv + (corners[j][1] + 0.5) * 0.5], (i * 4 + j) * 2);
    }
    const b = i * 4;
    idx.set([b, b + 1, b + 2, b, b + 2, b + 3], i * 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

/** A tree: trunk+branches, a dark inner canopy core, and leaf cards (vertex coloured). */
export function treeGeometry(seed: number, height = 6.5, leafCount = 2600): { trunk: THREE.BufferGeometry; canopy: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  const r = rng(seed);
  const trunkH = height * 0.5;
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.11, 0.19, trunkH, 10);
  trunk.translate(0, trunkH / 2, 0);
  parts.push(trunk);
  for (let i = 0; i < 3; i++) {
    const b = new THREE.CylinderGeometry(0.04, 0.08, 1.6, 6);
    b.translate(0, 0.8, 0);
    b.rotateZ((r() - 0.5) * 1.4);
    b.rotateY(r() * Math.PI * 2);
    b.translate(0, trunkH * (0.75 + r() * 0.2), 0);
    parts.push(b);
  }
  const trunkGeo = mergeGeometries(parts.map((p) => p.toNonIndexed()));
  parts.forEach((p) => p.dispose());
  const blobs: THREE.BufferGeometry[] = [];
  const volumes: { c: THREE.Vector3; r: number }[] = [];
  const center = new THREE.Vector3(0, trunkH + height * 0.22, 0);
  const count = 7;
  for (let i = 0; i < count; i++) {
    const rad = height * (0.15 + r() * 0.08);
    const a = (i / count) * Math.PI * 2 + r();
    const spread = i === 0 ? 0 : height * 0.2;
    const c = new THREE.Vector3(center.x + Math.cos(a) * spread, center.y + (r() - 0.35) * height * 0.18, center.z + Math.sin(a) * spread);
    volumes.push({ c, r: rad });
    // Shrunken, darkened core so the canopy never looks see-through-hollow.
    const g = blob(rad * 0.62, seed * 31 + i, AUTUMN.map((col) => col.clone().multiplyScalar(0.45)), 2);
    g.translate(c.x, c.y, c.z);
    blobs.push(g);
  }
  const canopy = mergeGeometries(blobs);
  blobs.forEach((b) => b.dispose());
  const leaves = leafCards(seed * 97, volumes, leafCount, height * 0.032);
  return { trunk: trunkGeo ?? new THREE.BufferGeometry(), canopy: canopy ?? new THREE.BufferGeometry(), leaves };
}

const GREENS = ["#5E7A3A", "#7C9446", "#9AA85A", "#4C6A34"].map((c) => new THREE.Color(c));

export function bushGeometry(seed: number, size: number): THREE.BufferGeometry {
  const r = rng(seed);
  const blobs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const g = blob(size * (0.35 + r() * 0.15), seed * 7 + i, GREENS, 2);
    g.translate((r() - 0.5) * size * 0.8, size * 0.3 + r() * size * 0.2, (r() - 0.5) * size * 0.5);
    blobs.push(g);
  }
  const out = mergeGeometries(blobs);
  blobs.forEach((b) => b.dispose());
  return out ?? new THREE.BufferGeometry();
}

/** Shape-based rounded rectangle plate (for glass panels). */
export function roundedPlate(w: number, h: number, radius: number, depth: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + radius, y);
  s.lineTo(x + w - radius, y);
  s.quadraticCurveTo(x + w, y, x + w, y + radius);
  s.lineTo(x + w, y + h - radius);
  s.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  s.lineTo(x + radius, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - radius);
  s.lineTo(x, y + radius);
  s.quadraticCurveTo(x, y, x + radius, y);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.3, bevelSize: depth * 0.3, bevelSegments: 3, curveSegments: 8 });
  g.translate(0, 0, -depth / 2);
  return g;
}
