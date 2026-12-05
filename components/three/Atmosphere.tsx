"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { cine } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";
import { rng } from "@/lib/math";
import { paintLeafAtlas } from "@/lib/placeholders/misc";
import { state3d } from "@/lib/three/state3d";
import { shared } from "@/lib/uniforms";

const SLICES = 14;

/* ------------------------------------------------------------------ */
/* Light shafts: stacked additive slices of each window, pushed along  */
/* the sun's travel direction. Cheap, soft, and correct in perspective. */
/* ------------------------------------------------------------------ */

const shaftVert = /* glsl */ `
attribute float aSlice;
uniform vec3 uTravel;
uniform float uLength;
varying vec2 vUv;
varying float vSlice;
varying vec3 vWorld;
void main(){
  vUv = uv;
  vSlice = aSlice;
  vec3 p = position + uTravel * (aSlice * uLength);
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const shaftFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
uniform float uTime;
uniform float uFloor;
varying vec2 vUv;
varying float vSlice;
varying vec3 vWorld;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){
  if (vWorld.y < uFloor) discard;
  vec2 e = smoothstep(vec2(0.0), vec2(0.12), vUv) * smoothstep(vec2(0.0), vec2(0.12), 1.0 - vUv);
  float edge = e.x * e.y;
  float along = (1.0 - vSlice) * smoothstep(0.0, 0.08, vSlice);
  float streak = 0.75 + 0.25 * n(vec2(vUv.x * 9.0 + uTime * 0.05, vSlice * 3.0));
  float a = edge * along * streak * uIntensity / ${SLICES.toFixed(1)};
  gl_FragColor = vec4(uColor * a, 1.0);
}`;

function Shafts() {
  const W = cine.scene3d.world;
  const S = cine.scene3d.shafts;
  const { geometry, material } = useMemo(() => {
    // One window quad per slice, all windows merged; the slice index drives the push.
    const pos: number[] = [];
    const uv: number[] = [];
    const slice: number[] = [];
    const idx: number[] = [];
    const x = W.facadeX + W.facadeThickness / 2 + 0.01;
    let base = 0;
    for (const [z0, z1] of W.windows) {
      for (let s = 0; s < SLICES; s++) {
        const k = s / (SLICES - 1);
        const corners: [number, number, number, number, number][] = [
          [x, W.windowSill, z0, 0, 0],
          [x, W.windowSill, z1, 1, 0],
          [x, W.windowTop, z1, 1, 1],
          [x, W.windowTop, z0, 0, 1],
        ];
        for (const c of corners) {
          pos.push(c[0], c[1], c[2]);
          uv.push(c[3], c[4]);
          slice.push(k);
        }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        base += 4;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("aSlice", new THREE.Float32BufferAttribute(slice, 1));
    g.setIndex(idx);
    g.computeBoundingSphere();
    if (g.boundingSphere) g.boundingSphere.radius += S.length;
    const m = new THREE.ShaderMaterial({
      vertexShader: shaftVert,
      fragmentShader: shaftFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTravel: { value: new THREE.Vector3() },
        uLength: { value: S.length },
        uColor: { value: new THREE.Color(S.color) },
        uIntensity: { value: S.intensity },
        uTime: shared.uTime,
        uFloor: { value: 0.0 },
      },
    });
    return { geometry: g, material: m };
  }, [W, S.length, S.color, S.intensity]);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useFrame(() => {
    const Sc = cine.scene3d.shafts;
    const u = material.uniforms;
    (u.uTravel.value as THREE.Vector3).set(...cine.scene3d.light.sunDir).normalize().negate();
    u.uLength.value = Sc.length;
    // Shafts read best from inside; fade them a little from the street.
    u.uIntensity.value = Sc.intensity * (0.55 + 0.45 * state3d.shot.indoor) * (1 - frameState.light.cloud);
  });
  return <mesh geometry={geometry} material={material} renderOrder={5} frustumCulled={false} />;
}

/* ------------------------------------------------------------------ */
/* Dust motes: drifting points, lit only where they sit in a sunbeam.  */
/* ------------------------------------------------------------------ */

const dustVert = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform float uSize;
uniform vec3 uSunDir;
uniform float uFacadeX;
uniform vec2 uWinY;
uniform vec4 uWinZ;
uniform vec3 uMin;
uniform vec3 uSizeBox;
uniform float uPixelRatio;
varying float vLit;
varying float vTw;
void main(){
  vec3 p = position;
  float t = uTime * (0.6 + aSeed.w * 0.6);
  p += vec3(sin(t * 0.31 + aSeed.x * 6.28), sin(t * 0.23 + aSeed.y * 6.28) * 0.7 + t * 0.03, cos(t * 0.27 + aSeed.z * 6.28)) * 0.25;
  p = uMin + mod(p - uMin, uSizeBox);
  // March back toward the sun to the façade plane: lit if that ray passes through a window.
  vec3 d = normalize(uSunDir);
  float k = (uFacadeX - p.x) / d.x;
  vec3 hit = p + d * k;
  float inY = step(uWinY.x, hit.y) * step(hit.y, uWinY.y);
  float inZ = max(step(uWinZ.x, hit.z) * step(hit.z, uWinZ.y), step(uWinZ.z, hit.z) * step(hit.z, uWinZ.w));
  vLit = mix(0.12, 1.0, inY * inZ * step(0.0, k));
  vTw = 0.6 + 0.4 * sin(uTime * 2.0 + aSeed.x * 40.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uPixelRatio * (300.0 / -mv.z) * (0.5 + aSeed.z);
}`;

const dustFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uBrightness;
uniform float uOpacity;
varying float vLit;
varying float vTw;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.0, length(c));
  gl_FragColor = vec4(uColor * a * vLit * vTw * uBrightness * uOpacity, 1.0);
}`;

function Dust({ mobile }: { mobile: boolean }) {
  const W = cine.scene3d.world;
  const D = cine.scene3d.dust;
  const count = mobile ? D.mobileCount : D.count;
  const { geometry, material } = useMemo(() => {
    const r = rng(99);
    const min = new THREE.Vector3(W.facadeX + 0.3, 0.1, W.officeFromZ + 0.3);
    const size = new THREE.Vector3(W.officeBackX - W.facadeX - 0.6, W.officeHeight - 0.3, W.officeToZ - W.officeFromZ - 0.6);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      // Concentrate motes toward the windows, where the beams are.
      const fx = Math.pow(r(), 1.6);
      pos.set([min.x + fx * size.x, min.y + r() * size.y, min.z + r() * size.z], i * 3);
      seed.set([r(), r(), r(), r()], i * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
    const m = new THREE.ShaderMaterial({
      vertexShader: dustVert,
      fragmentShader: dustFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: shared.uTime,
        uSize: { value: D.size },
        uSunDir: { value: new THREE.Vector3(...cine.scene3d.light.sunDir) },
        uFacadeX: { value: W.facadeX },
        uWinY: { value: new THREE.Vector2(W.windowSill, W.windowTop) },
        uWinZ: { value: new THREE.Vector4(W.windows[0][0], W.windows[0][1], W.windows[1]?.[0] ?? 0, W.windows[1]?.[1] ?? 0) },
        uMin: { value: min },
        uSizeBox: { value: size },
        uPixelRatio: { value: 1 },
        uColor: { value: new THREE.Color(cine.scene3d.shafts.color) },
        uBrightness: { value: D.brightness },
        uOpacity: { value: 1 },
      },
    });
    return { geometry: g, material: m };
  }, [W, D.size, D.brightness, count]);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useFrame((state) => {
    const u = material.uniforms;
    u.uPixelRatio.value = state.gl.getPixelRatio();
    u.uBrightness.value = cine.scene3d.dust.brightness;
    (u.uSunDir.value as THREE.Vector3).set(...cine.scene3d.light.sunDir);
    u.uOpacity.value = (0.25 + 0.75 * state3d.shot.indoor) * (1 - frameState.light.cloud);
  });
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={6} />;
}

/* ------------------------------------------------------------------ */
/* Falling leaves over the street: one instanced draw, motion in GLSL. */
/* ------------------------------------------------------------------ */

const leafVert = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform vec3 uCenter;
uniform vec3 uArea;
uniform float uFall;
uniform float uSize;
uniform float uMaxX;
varying vec2 vUv;
varying float vShade;
varying float vInside;
mat3 rotA(vec3 ax, float a){ ax = normalize(ax); float s = sin(a), c = cos(a), o = 1.0 - c;
  return mat3(o*ax.x*ax.x + c, o*ax.x*ax.y + ax.z*s, o*ax.z*ax.x - ax.y*s,
              o*ax.x*ax.y - ax.z*s, o*ax.y*ax.y + c, o*ax.y*ax.z + ax.x*s,
              o*ax.z*ax.x + ax.y*s, o*ax.y*ax.z - ax.x*s, o*ax.z*ax.z + c); }
void main(){
  float t = uTime * uFall * (0.7 + aSeed.w * 0.6);
  vec3 p = vec3(aSeed.x - 0.5, 1.0 - fract(aSeed.y + t / uArea.y), aSeed.z - 0.5) * uArea;
  float sway = uTime * (0.8 + aSeed.w);
  p.x += sin(sway + aSeed.x * 20.0) * 0.5;
  p.z += cos(sway * 0.7 + aSeed.z * 20.0) * 0.4;
  p += uCenter;
  mat3 R = rotA(vec3(aSeed.x - 0.5, 0.6, aSeed.z - 0.5), uTime * (1.0 + aSeed.w * 2.0) + aSeed.y * 30.0);
  vec3 local = R * (position * uSize * (0.7 + aSeed.w * 0.6));
  vShade = 0.65 + 0.35 * abs((R * vec3(0.0, 0.0, 1.0)).y);
  // Pick one of the 2x2 atlas cells.
  float cell = floor(aSeed.w * 4.0);
  vUv = (uv + vec2(mod(cell, 2.0), floor(cell / 2.0))) * 0.5;
  vInside = step(uMaxX, p.x);
  gl_Position = projectionMatrix * viewMatrix * vec4(p + local, 1.0);
}`;

const leafFrag = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uLight;
uniform float uOpacity;
varying vec2 vUv;
varying float vShade;
varying float vInside;
void main(){
  // Leaves never drift through the studio wall.
  if (vInside > 0.5) discard;
  vec4 c = texture2D(uMap, vUv);
  if (c.a < 0.45) discard;
  gl_FragColor = vec4(c.rgb * uLight * vShade, uOpacity);
  #include <colorspace_fragment>
}`;

function Leaves({ mobile }: { mobile: boolean }) {
  const Lv = cine.scene3d.leaves;
  const count = mobile ? Lv.mobileCount : Lv.count;
  const { geometry, material, texture } = useMemo(() => {
    const r = rng(7);
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    g.setAttribute("uv", base.getAttribute("uv"));
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) seeds.set([r(), r(), r(), r()], i * 4);
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = count;
    const tex = new THREE.CanvasTexture(paintLeafAtlas(256));
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.ShaderMaterial({
      vertexShader: leafVert,
      fragmentShader: leafFrag,
      side: THREE.DoubleSide,
      transparent: false,
      uniforms: {
        uTime: shared.uTime,
        uCenter: { value: new THREE.Vector3(1.5, 0, -10) },
        uArea: { value: new THREE.Vector3(...Lv.area) },
        uFall: { value: Lv.fallSpeed },
        uSize: { value: Lv.size },
        uMap: { value: tex },
        uLight: { value: new THREE.Color(1.15, 1.05, 0.95) },
        uOpacity: { value: 1 },
        uMaxX: { value: cine.scene3d.world.facadeX - 0.2 },
      },
    });
    return { geometry: g, material: m, texture: tex };
  }, [count, Lv.area, Lv.fallSpeed, Lv.size]);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
    [geometry, material, texture],
  );
  useFrame(() => {
    // Leaves fall around the street part of the camera's journey.
    const c = material.uniforms.uCenter.value as THREE.Vector3;
    const p = state3d.pose.position;
    c.set(Math.min(p.x, cine.scene3d.world.facadeX - 4) + 0.5, 0, p.z - 4);
    material.uniforms.uFall.value = cine.scene3d.leaves.fallSpeed;
  });
  return <mesh geometry={geometry} material={material} frustumCulled={false} castShadow={false} />;
}

/** Volumetric-looking sun shafts, sunlit dust and falling leaves. */
export default function Atmosphere({ mobile }: { mobile: boolean }) {
  return (
    <>
      <Shafts />
      <Dust mobile={mobile} />
      <Leaves mobile={mobile} />
    </>
  );
}
