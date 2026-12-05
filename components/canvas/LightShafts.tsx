"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { cine } from "@/lib/config/cinematics";
import { OFFICE } from "@/lib/config/scenes";
import { frameState } from "@/lib/frameState";
import { rng } from "@/lib/math";
import { WINDOW_SLOTS } from "@/lib/placeholders/office";
import { dustFragment, dustVertex, shaftFragment, simpleVertex } from "@/lib/shaders";
import { shared } from "@/lib/uniforms";

const SHAFT_LENGTH = 9;
const SHAFT_WIDTH = 1.25;

/** Window centres on the back wall (office-local), plus a fourth split shaft. */
function shaftOrigins(): THREE.Vector3[] {
  const xs = WINDOW_SLOTS.map((s) => (s.x + s.w / 2) * OFFICE.width - OFFICE.width / 2);
  const y = ((1 - WINDOW_SLOTS[0].top + (1 - WINDOW_SLOTS[0].bottom)) / 2) * OFFICE.height + 0.3;
  const pts = xs.map((x) => new THREE.Vector3(x, y, cine.world.windowWallZ + 0.05));
  pts.push(new THREE.Vector3((xs[1] + xs[2]) / 2, y + 0.4, cine.world.windowWallZ + 0.05));
  return pts.slice(0, cine.light.office.shaftCount);
}

const dir = new THREE.Vector3();
const down = new THREE.Vector3(0, -1, 0);

/** Additive light shafts through the windows + 300 Brownian dust motes, brighter inside the shafts. */
export default function LightShafts() {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const pixelRatio = useThree((st) => st.viewport.dpr);
  const origins = useMemo(() => shaftOrigins(), []);
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(SHAFT_WIDTH, SHAFT_LENGTH);
    g.translate(0, -SHAFT_LENGTH / 2, 0);
    return g;
  }, []);
  const shaftMats = useMemo(
    () =>
      origins.map(
        (_, i) =>
          new THREE.ShaderMaterial({
            vertexShader: simpleVertex,
            fragmentShader: shaftFragment,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            uniforms: { uTime: shared.uTime, uOpacity: { value: 0 }, uColor: shared.uKeyColor, uSeed: { value: i * 3.7 } },
          }),
      ),
    [origins],
  );

  const count = cine.light.office.dustCount;
  const dust = useMemo(() => {
    const r = rng(77);
    const pos = new Float32Array(count * 3);
    const rand = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (r() - 0.5) * (OFFICE.width - 1);
      pos[i * 3 + 1] = 0.2 + r() * (OFFICE.height - 0.6);
      pos[i * 3 + 2] = cine.world.windowWallZ + 0.2 + r() * (OFFICE.depth - 1);
      for (let k = 0; k < 4; k++) rand[i * 4 + k] = r();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aRand", new THREE.BufferAttribute(rand, 4));
    const m = new THREE.ShaderMaterial({
      vertexShader: dustVertex,
      fragmentShader: dustFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: shared.uTime,
        uPixelRatio: { value: pixelRatio },
        uSizeMin: { value: cine.light.office.dustSizeMin },
        uSizeMax: { value: cine.light.office.dustSizeMax },
        uBoxMin: { value: new THREE.Vector3(-OFFICE.width / 2 + 0.5, 0.2, cine.world.windowWallZ + 0.2) },
        uBoxSize: { value: new THREE.Vector3(OFFICE.width - 1, OFFICE.height - 0.6, OFFICE.depth - 1) },
        uShaftDir: { value: new THREE.Vector3(0, -0.4, 1).normalize() },
        uShaftOrigins: { value: origins.map((o) => o.clone()) },
        uShaftWidth: { value: SHAFT_WIDTH * 0.5 },
        uShaftBoost: { value: cine.light.office.dustShaftBoost },
        uColor: shared.uKeyColor,
        uOpacity: { value: 0 },
      },
    });
    return { g, m };
  }, [count, origins, pixelRatio]);

  useEffect(
    () => () => {
      geometry.dispose();
      shaftMats.forEach((m) => m.dispose());
      dust.g.dispose();
      dust.m.dispose();
    },
    [geometry, shaftMats, dust],
  );

  useFrame((state) => {
    const L = cine.light.office;
    const reveal = shared.uOfficeReveal.value;
    // Light travels opposite to the sun direction (into the room).
    dir.copy(shared.uSunDir.value).multiplyScalar(-1).normalize();
    const breath = Math.sin(state.clock.elapsedTime * Math.PI * 2 * L.shaftHz) * L.shaftBreath;
    const o = (L.shaftOpacity + breath) * frameState.light.keyLight * reveal;
    groups.current.forEach((g) => {
      if (!g) return;
      g.quaternion.setFromUnitVectors(down, dir);
      g.visible = o > 0.002;
    });
    shaftMats.forEach((m) => (m.uniforms.uOpacity.value = o));
    dust.m.uniforms.uShaftDir.value.copy(dir);
    dust.m.uniforms.uOpacity.value = reveal * (0.4 + 0.6 * frameState.light.keyLight);
  });

  return (
    <group>
      {origins.map((o, i) => (
        <group key={i} position={o} ref={(el) => void (groups.current[i] = el)}>
          <mesh geometry={geometry} material={shaftMats[i]} renderOrder={40} />
          <mesh geometry={geometry} material={shaftMats[i]} rotation={[0, Math.PI / 2, 0]} renderOrder={40} />
        </group>
      ))}
      <points geometry={dust.g} material={dust.m} renderOrder={41} frustumCulled={false} />
    </group>
  );
}
