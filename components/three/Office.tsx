"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useDisposables, useDisposeAll } from "@/components/three/Street";
import { cine } from "@/lib/config/cinematics";
import { lerp, smoothstep } from "@/lib/math";
import { state3d } from "@/lib/three/state3d";
import { applyTriplanar } from "@/lib/three/pbr";
import { surfaceKit } from "@/lib/three/surface";
import { bushGeometry, withSway } from "@/lib/three/geometry";
import { bookshelfTexture, plasterTexture, posterTexture, rugTexture, screenTexture, woodFloorTexture } from "@/lib/three/textures";

/** Main desk layout (the character sits at it, facing −z). */
export const DESK = { x: 7.4, z: -12.8, width: 1.7, depth: 0.8, top: 0.75 };

/** Studio interior behind the façade: walls, ceiling, wooden floor, desks, shelves, plants, lamps. */
export default function Office() {
  const d = useDisposables();
  useDisposeAll(d);
  const W = cine.scene3d.world;
  const x0 = W.facadeX + W.facadeThickness;
  const x1 = W.officeBackX;
  const z0 = W.officeFromZ;
  const z1 = W.officeToZ;
  const H = W.officeHeight;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;

  const m = useMemo(() => {
    const floor = d.add(new THREE.MeshStandardMaterial({ map: d.add(woodFloorTexture([(x1 - x0) / 3, (z1 - z0) / 3])), roughness: 0.5 }));
    const wall = d.add(new THREE.MeshStandardMaterial({ map: d.add(plasterTexture("#EFE9DC", [3, 1], 12)), roughness: 0.92 }));
    const ceiling = d.add(new THREE.MeshStandardMaterial({ color: "#F4F0E8", roughness: 0.95 }));
    const wood = d.add(new THREE.MeshStandardMaterial({ color: "#B07A4F", roughness: 0.55 }));
    const darkWood = d.add(new THREE.MeshStandardMaterial({ color: "#5A3D27", roughness: 0.6 }));
    const metal = d.add(new THREE.MeshStandardMaterial({ color: "#2B2F33", roughness: 0.35, metalness: 0.8 }));
    const fabric = d.add(new THREE.MeshPhysicalMaterial({ color: "#27427A", roughness: 0.9, sheen: 1, sheenColor: new THREE.Color("#8FB7DA") }));
    const plastic = d.add(new THREE.MeshStandardMaterial({ color: "#E9E4DA", roughness: 0.4 }));
    const screen = d.add(new THREE.MeshStandardMaterial({ map: d.add(screenTexture()), emissiveMap: d.add(screenTexture()), emissive: new THREE.Color("#FFFFFF"), emissiveIntensity: 1.1, roughness: 0.2 }));
    const books = d.add(new THREE.MeshStandardMaterial({ map: d.add(bookshelfTexture()), roughness: 0.8 }));
    const rug = d.add(new THREE.MeshStandardMaterial({ map: d.add(rugTexture()), roughness: 1 }));
    const pot = d.add(new THREE.MeshStandardMaterial({ color: "#E07A3C", roughness: 0.75 }));
    const leaves = d.add(withSway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 0.006, 0.6));
    const ceramic = d.add(new THREE.MeshStandardMaterial({ color: "#EFE9DC", roughness: 0.3 }));
    const bulb = d.add(new THREE.MeshStandardMaterial({ color: "#FFE6B8", emissive: new THREE.Color("#FFC877"), emissiveIntensity: 3 }));
    const posters = [1, 2].map((i) => d.add(new THREE.MeshStandardMaterial({ map: d.add(posterTexture(90 + i)), roughness: 0.7 })));
    const k = surfaceKit(d);
    k.fromMap(floor, { strength: 1.4, blur: 0, roughness: 0.42, roughnessRange: 0.25 });
    k.fromMap(wall, { strength: 2, blur: 2, roughness: 0.9, roughnessRange: 0.1 });
    k.fromMap(rug, { strength: 3, blur: 0, roughness: 1, roughnessRange: 0 });
    k.fromMap(books, { strength: 1.5, blur: 0, roughness: 0.75, roughnessRange: 0.15 });
    k.micro(ceiling, "plaster", 0.8, 0.35);
    k.micro(wood, "wood", 0.7, 0.45);
    k.micro(darkWood, "wood", 0.7, 0.45);
    k.micro(metal, "metal", 0.4, 0.3);
    k.micro(fabric, "knit", 0.06, 0.7);
    k.micro(plastic, "plaster", 0.3, 0.12);
    k.micro(pot, "concrete", 0.3, 0.5);
    applyTriplanar(floor, "floor");
    applyTriplanar(wall, "wall", { tint: "#F4EEE2" });
    applyTriplanar(ceiling, "wall", { tint: "#F8F4EC", normalScale: 0.5 });
    applyTriplanar(wood, "deskwood", { roughness: 0.8 });
    applyTriplanar(darkWood, "deskwood", { tint: "#6E4C34", roughness: 0.85 });
    return { floor, wall, ceiling, wood, darkWood, metal, fabric, plastic, screen, books, rug, pot, leaves, ceramic, bulb, posters };
  }, [d, x0, x1, z0, z1]);

  const box = useMemo(() => d.add(new THREE.BoxGeometry(1, 1, 1)), [d]);
  const plants = useMemo(() => [0, 1].map((i) => d.add(bushGeometry(80 + i, 1.0))), [d]);

  const desk = ({ x, z, rot = 0, main = false }: { x: number; z: number; rot?: number; main?: boolean }) => (
    <group key={`desk${x},${z}`} position={[x, 0, z]} rotation-y={rot}>
      <mesh position={[0, DESK.top - 0.02, 0]} scale={[DESK.width, 0.04, DESK.depth]} geometry={box} material={m.wood} castShadow receiveShadow />
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * (DESK.width / 2 - 0.06), (DESK.top - 0.04) / 2, sz * (DESK.depth / 2 - 0.06)]} scale={[0.04, DESK.top - 0.04, 0.04]} geometry={box} material={m.metal} castShadow />
        )),
      )}
      {/* Monitor, facing +z */}
      <mesh position={[0, 0.79, -0.25]} scale={[0.22, 0.02, 0.16]} geometry={box} material={m.metal} castShadow />
      <mesh position={[0, 0.92, -0.27]} scale={[0.04, 0.26, 0.03]} geometry={box} material={m.metal} castShadow />
      <mesh position={[0, 1.08, -0.24]} scale={[0.66, 0.4, 0.03]} geometry={box} material={m.metal} castShadow />
      <mesh position={[0, 1.08, -0.223]} material={m.screen}>
        <planeGeometry args={[0.62, 0.36]} />
      </mesh>
      {/* Keyboard, mouse, mug */}
      <mesh position={[0, 0.765, 0.25]} scale={[0.42, 0.016, 0.14]} geometry={box} material={m.plastic} castShadow receiveShadow />
      <mesh position={[0.32, 0.765, 0.25]} scale={[0.06, 0.02, 0.1]} geometry={box} material={m.plastic} castShadow />
      <mesh position={[-0.55, 0.8, 0.05]} material={m.ceramic} castShadow>
        <cylinderGeometry args={[0.04, 0.035, 0.1, 16]} />
      </mesh>
      {main && (
        <>
          {/* Desk lamp + notebook + small plant */}
          <mesh position={[-0.65, 0.76, -0.2]} scale={[0.14, 0.02, 0.14]} geometry={box} material={m.metal} castShadow />
          <mesh position={[-0.65, 1.0, -0.2]} rotation-z={0.25} scale={[0.02, 0.48, 0.02]} geometry={box} material={m.metal} castShadow />
          <mesh position={[-0.55, 1.22, -0.2]} rotation-z={-1.1} material={m.metal} castShadow>
            <coneGeometry args={[0.08, 0.14, 16, 1, true]} />
          </mesh>
          <mesh position={[-0.5, 1.18, -0.2]} material={m.bulb}>
            <sphereGeometry args={[0.025, 10, 8]} />
          </mesh>
          <mesh position={[0.45, 0.76, 0.02]} rotation-y={0.3} scale={[0.22, 0.015, 0.3]} geometry={box} material={m.fabric} castShadow receiveShadow />
          <mesh position={[0.66, 0.82, -0.22]} material={m.pot} castShadow>
            <cylinderGeometry args={[0.06, 0.05, 0.12, 16]} />
          </mesh>
          <mesh position={[0.66, 0.9, -0.22]} scale={0.18} geometry={plants[1]} material={m.leaves} castShadow />
        </>
      )}
    </group>
  );

  const chair = ({ x, z, rot = 0, chairRef }: { x: number; z: number; rot?: number; chairRef?: React.Ref<THREE.Group> }) => (
    <group key={`chair${x},${z}`} ref={chairRef} position={[x, 0, z]} rotation-y={rot}>
      <mesh position={[0, 0.44, 0]} scale={[0.48, 0.08, 0.46]} geometry={box} material={m.fabric} castShadow receiveShadow />
      <mesh position={[0, 0.8, 0.24]} rotation-x={-0.12} scale={[0.46, 0.6, 0.07]} geometry={box} material={m.fabric} castShadow receiveShadow />
      <mesh position={[0, 0.22, 0]} scale={[0.05, 0.4, 0.05]} geometry={box} material={m.metal} castShadow />
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[Math.sin((i / 5) * Math.PI * 2) * 0.2, 0.04, Math.cos((i / 5) * Math.PI * 2) * 0.2]} rotation-y={(i / 5) * Math.PI * 2} scale={[0.04, 0.03, 0.42]} geometry={box} material={m.metal} castShadow />
      ))}
    </group>
  );

  // The desk chair waits pulled out, then slides in under the character as they sit.
  const mainChair = useRef<THREE.Group>(null);
  useFrame(() => {
    const c = mainChair.current;
    if (!c) return;
    const out = cine.scene3d.character.chairOut;
    const k = smoothstep(0, 0.6, state3d.pose.sit);
    c.position.set(lerp(out[0], DESK.x, k), 0, lerp(out[1], DESK.z + 0.95, k));
    c.rotation.y = lerp((out[2] * Math.PI) / 180, 0, k);
  });

  return (
    <group>
      {/* Shell */}
      <mesh rotation-x={-Math.PI / 2} position={[cx, 0.002, cz]} material={m.floor} receiveShadow>
        <planeGeometry args={[x1 - x0, z1 - z0]} />
      </mesh>
      <mesh position={[cx - W.facadeThickness / 2, H + 0.08, cz]} scale={[x1 - x0 + W.facadeThickness + 0.3, 0.16, z1 - z0 + 0.6]} geometry={box} material={m.ceiling} castShadow receiveShadow />
      <mesh position={[x1 + 0.15, H / 2, cz]} scale={[0.3, H, z1 - z0 + 0.6]} geometry={box} material={m.wall} castShadow receiveShadow />
      <mesh position={[cx, H / 2, z0 - 0.15]} scale={[x1 - x0 + 0.6, H, 0.3]} geometry={box} material={m.wall} castShadow receiveShadow />
      <mesh position={[cx, H / 2, z1 + 0.15]} scale={[x1 - x0 + 0.6, H, 0.3]} geometry={box} material={m.wall} castShadow receiveShadow />
      {/* Skirting */}
      <mesh position={[x1 - 0.01, 0.05, cz]} scale={[0.03, 0.1, z1 - z0]} geometry={box} material={m.darkWood} receiveShadow />

      {/* Main desk and chair (the character sits here) */}
      <mesh rotation-x={-Math.PI / 2} position={[DESK.x, 0.006, DESK.z + 0.45]} material={m.rug} receiveShadow>
        <planeGeometry args={[2.6, 2.2]} />
      </mesh>
      {desk({ x: DESK.x, z: DESK.z, main: true })}
      {chair({ x: DESK.x, z: DESK.z + 0.95, chairRef: mainChair })}

      {/* Second row of desks */}
      {desk({ x: 10.6, z: -6.2, rot: -Math.PI / 2 })}
      {chair({ x: 9.7, z: -6.2, rot: -Math.PI / 2 })}
      {desk({ x: 10.6, z: -14.4, rot: -Math.PI / 2 })}
      {chair({ x: 9.7, z: -14.4, rot: -Math.PI / 2 })}

      {/* Bookshelf on the back wall */}
      <group position={[x1 - 0.2, 0, -9.6]}>
        <mesh position={[0, 1.1, 0]} scale={[0.36, 2.2, 3.0]} geometry={box} material={[m.darkWood, m.books, m.darkWood, m.darkWood, m.darkWood, m.darkWood]} castShadow receiveShadow />
      </group>

      {/* Posters on the far side wall */}
      {[8.4, 10.6].map((x, i) => (
        <mesh key={x} position={[x, 1.75, z0 + 0.02]} material={m.posters[i]}>
          <planeGeometry args={[0.75, 1.0]} />
        </mesh>
      ))}

      {/* Floor plants */}
      {[
        [x1 - 0.6, z1 - 0.6],
        [x1 - 0.6, z0 + 0.7],
      ].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.25, 0]} material={m.pot} castShadow receiveShadow>
            <cylinderGeometry args={[0.24, 0.19, 0.5, 20]} />
          </mesh>
          <mesh position={[0, 0.45, 0]} scale={[0.9, 1.4, 0.9]} geometry={plants[i]} material={m.leaves} castShadow />
        </group>
      ))}

      {/* Pendant lamps */}
      {[
        [DESK.x, DESK.z],
        [10.6, -6.2],
        [10.6, -14.4],
      ].map(([x, z], i) => (
        <group key={i} position={[x, H, z]}>
          <mesh position={[0, -0.5, 0]} scale={[0.01, 1.0, 0.01]} geometry={box} material={m.metal} />
          <mesh position={[0, -1.05, 0]} material={m.metal} castShadow>
            <coneGeometry args={[0.2, 0.16, 20, 1, true]} />
          </mesh>
          <mesh position={[0, -1.1, 0]} material={m.bulb}>
            <sphereGeometry args={[0.05, 12, 10]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
