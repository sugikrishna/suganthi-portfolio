"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { cine, type Vec3 } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";
import { clamp, lerp } from "@/lib/math";
import { cloudFragment, simpleVertex } from "@/lib/shaders";
import { shared } from "@/lib/uniforms";

function makeCloudMaterial(seed: number, coverage: number, scale: [number, number], depthTest = true): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: simpleVertex,
    fragmentShader: cloudFragment,
    transparent: true,
    depthWrite: false,
    depthTest,
    uniforms: {
      uTime: shared.uTime,
      uSunColor: shared.uSunColor,
      uSkyColor: shared.uSkyColor,
      uRimDir: shared.uRimDir,
      uDrift: { value: cine.clouds.drift },
      uCoverage: { value: coverage },
      uSoftness: { value: 0.18 },
      uOpacity: { value: 1 },
      uSeed: { value: seed },
      uScale: { value: new THREE.Vector2(scale[0], scale[1]) },
    },
  });
}

/** Large painted-cloud plane drifting in the sky (lit by the shared sun). */
export function SkyClouds({ position, size, seed, renderOrder, opacity }: { position: Vec3; size: [number, number]; seed: number; renderOrder: number; opacity?: () => number }) {
  const mesh = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => new THREE.PlaneGeometry(size[0], size[1]), [size]);
  const material = useMemo(() => makeCloudMaterial(seed, 0.5, [3.2, 1.2]), [seed]);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useFrame(() => {
    const o = opacity ? opacity() : 1;
    material.uniforms.uOpacity.value = o;
    if (mesh.current) mesh.current.visible = o > 0.002;
  });
  return <mesh ref={mesh} geometry={geometry} material={material} position={position} renderOrder={renderOrder} />;
}

const LAYERS = [
  { dist: 1.0, seed: 3.1, delay: 0.45 },
  { dist: 1.8, seed: 7.7, delay: 0.3 },
  { dist: 3.0, seed: 1.9, delay: 0.15 },
  { dist: 4.6, seed: 5.3, delay: 0.0 },
];

/** Camera-space cloud bank that rolls in and fills the screen (section 2 → 3 transition). */
export function CloudBank() {
  const group = useRef<THREE.Group>(null);
  const camera = useThree((st) => st.camera) as THREE.PerspectiveCamera;
  const geometry = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const materials = useMemo(() => LAYERS.map((l) => makeCloudMaterial(l.seed, 0.9, [2.2, 1.4], false)), []);
  useEffect(
    () => () => {
      geometry.dispose();
      materials.forEach((m) => m.dispose());
    },
    [geometry, materials],
  );

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const k = frameState.light.cloud;
    g.visible = k > 0.001;
    if (!g.visible) return;
    g.position.copy(camera.position);
    g.quaternion.copy(camera.quaternion);
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    g.children.forEach((child, i) => {
      const l = LAYERS[i];
      const local = clamp((k - l.delay) / (1 - l.delay));
      const roll = 1 - local;
      const d = l.dist + roll * 3.5;
      const h = 2 * d * tanV * 1.35;
      child.position.set(0, -roll * h * 0.35, -d);
      child.scale.set(h * camera.aspect, h, 1);
      const m = materials[i];
      m.uniforms.uCoverage.value = lerp(0.95, i === 0 ? -0.2 : 0.25, local);
      m.uniforms.uOpacity.value = clamp(local * 1.6);
    });
  });

  return (
    <group ref={group}>
      {materials.map((m, i) => (
        <mesh key={i} geometry={geometry} material={m} renderOrder={200 + (LAYERS.length - i)} frustumCulled={false} />
      ))}
    </group>
  );
}
