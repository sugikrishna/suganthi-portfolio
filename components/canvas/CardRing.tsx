"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { cine } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";
import { cardFragment, simpleVertex } from "@/lib/shaders";
import { shared } from "@/lib/uniforms";

/** Cylinder of painted work cards that frames the hero at the top and bottom edges and turns with scroll. */
export default function CardRing({ cards }: { cards: THREE.Texture[] }) {
  const group = useRef<THREE.Group>(null);
  const idle = useRef(0);
  const { count, radius, rows, cardSize, center } = cine.ring;
  const geometry = useMemo(() => new THREE.PlaneGeometry(cardSize[0], cardSize[1]), [cardSize]);
  const materials = useMemo(
    () =>
      Array.from({ length: count }, (_, i) =>
        new THREE.ShaderMaterial({
          vertexShader: simpleVertex,
          fragmentShader: cardFragment,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { uMap: { value: cards[i % cards.length] }, uOpacity: { value: 1 }, uAmbient: shared.uAmbient },
        }),
      ),
    [cards, count],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      materials.forEach((m) => m.dispose());
    },
    [geometry, materials],
  );

  useFrame((state, dtRaw) => {
    const g = group.current;
    if (!g) return;
    const o = frameState.light.ring;
    g.visible = o > 0.002;
    if (!g.visible) return;
    const dt = Math.min(dtRaw, 1 / 20);
    idle.current += dt * cine.ring.idleSpin * (1 + Math.abs(frameState.velocity) * cine.scroll.velocity.ringSpinBoost * 10);
    g.rotation.y = frameState.s * cine.ring.spinPerVh + idle.current;
    g.children.forEach((child, i) => {
      child.position.y = rows[i % 2] + Math.sin(state.clock.elapsedTime * 0.6 + i) * 0.04;
    });
    materials.forEach((m) => (m.uniforms.uOpacity.value = o));
  });

  return (
    <group ref={group} position={center}>
      {materials.map((m, i) => {
        const a = (i / count) * Math.PI * 2 + (i % 2) * (Math.PI / count);
        return (
          <mesh
            key={i}
            geometry={geometry}
            material={m}
            position={[Math.sin(a) * radius, rows[i % 2], Math.cos(a) * radius]}
            rotation={[i % 2 === 0 ? -0.12 : 0.12, a, 0]}
            renderOrder={9}
          />
        );
      })}
    </group>
  );
}
