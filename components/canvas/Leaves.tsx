"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { cine } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";
import { rng } from "@/lib/math";
import { leafFragment, leafVertex } from "@/lib/shaders";
import { shared } from "@/lib/uniforms";

interface LeafFieldProps {
  map: THREE.Texture;
  count: number;
  boxMin: [number, number, number];
  boxSize: [number, number, number];
  seed: number;
  followCamera?: boolean;
  sizeScale?: number;
}

function LeafField({ map, count, boxMin, boxSize, seed, followCamera, sizeScale = 1 }: LeafFieldProps) {
  const mesh = useRef<THREE.Mesh>(null);
  const camera = useThree((st) => st.camera);
  const fall = useRef(0);
  const geometry = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    g.setAttribute("uv", base.getAttribute("uv"));
    const r = rng(seed);
    const off = new Float32Array(count * 3);
    const rand = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      off[i * 3] = boxMin[0] + r() * boxSize[0];
      off[i * 3 + 1] = boxMin[1] + r() * boxSize[1];
      off[i * 3 + 2] = boxMin[2] + r() * boxSize[2];
      for (let k = 0; k < 4; k++) rand[i * 4 + k] = r();
    }
    g.setAttribute("aOffset", new THREE.InstancedBufferAttribute(off, 3));
    g.setAttribute("aRand", new THREE.InstancedBufferAttribute(rand, 4));
    g.instanceCount = count;
    base.dispose();
    return g;
  }, [count, boxMin, boxSize, seed]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: leafVertex,
        fragmentShader: leafFragment,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: true,
        uniforms: {
          uMap: { value: map },
          uFall: { value: 0 },
          uTime: shared.uTime,
          uSunColor: shared.uSunColor,
          uBoxMin: { value: new THREE.Vector3(...boxMin) },
          uBoxSize: { value: new THREE.Vector3(...boxSize) },
          uFlutter: { value: cine.leaves.flutter },
          uSize: { value: cine.leaves.size * sizeScale },
          uDriftAmt: { value: cine.leaves.drift },
          uOpacity: { value: 1 },
        },
      }),
    [map, boxMin, boxSize, sizeScale],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useFrame((_, dtRaw) => {
    const m = mesh.current;
    if (!m) return;
    const dt = Math.min(dtRaw, 1 / 20);
    const o = 1 - frameState.shot.indoor;
    m.visible = o > 0.01;
    if (!m.visible) return;
    const boost = 1 + Math.abs(frameState.velocity) * (cine.scroll.velocity.leafFallMultiplier - 1);
    fall.current += dt * cine.leaves.fallSpeed * boost;
    material.uniforms.uFall.value = fall.current;
    material.uniforms.uOpacity.value = o;
    if (followCamera) {
      m.position.copy(camera.position);
      m.quaternion.copy(camera.quaternion);
    }
  });

  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} renderOrder={11} />;
}

const FAR_MIN: [number, number, number] = [-8, 0, -16];
const FAR_SIZE: [number, number, number] = [18, 7.5, 24];
const NEAR_MIN: [number, number, number] = [-1.6, -1.1, -3.2];
const NEAR_SIZE: [number, number, number] = [3.2, 2.2, 2.0];

/** Falling autumn leaves: a world field plus a few just in front of the lens (DOF-blurred). */
export default function Leaves({ map, mobile }: { map: THREE.Texture; mobile: boolean }) {
  const count = mobile ? cine.leaves.mobileCount : cine.leaves.count;
  const near = mobile ? 0 : Math.round(count * cine.leaves.nearFraction);
  return (
    <>
      <LeafField map={map} count={count - near} boxMin={FAR_MIN} boxSize={FAR_SIZE} seed={5} />
      {near > 0 && <LeafField map={map} count={near} boxMin={NEAR_MIN} boxSize={NEAR_SIZE} seed={9} followCamera sizeScale={0.8} />}
    </>
  );
}
