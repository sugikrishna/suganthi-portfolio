"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { cine } from "@/lib/config/cinematics";
import { rng } from "@/lib/math";
import { bushGeometry, treeGeometry, withSway } from "@/lib/three/geometry";
import { paintLeafAtlas } from "@/lib/placeholders/misc";
import { applyTriplanar } from "@/lib/three/pbr";
import { surfaceKit } from "@/lib/three/surface";
import { asphaltTexture, bannerTexture, facadeTexture, pavingTexture, plasterTexture, signTexture } from "@/lib/three/textures";

type Box = { size: [number, number, number]; pos: [number, number, number] };

/** Collects GPU resources created in a component so they are disposed on unmount. */
function useDisposables(): { add: <T extends { dispose: () => void }>(x: T) => T; list: { dispose: () => void }[] } {
  return useMemo(() => {
    const list: { dispose: () => void }[] = [];
    return {
      list,
      add: <T extends { dispose: () => void }>(x: T) => {
        list.push(x);
        return x;
      },
    };
  }, []);
}

export function useDisposeAll(d: { list: { dispose: () => void }[] }): void {
  useEffect(() => () => d.list.forEach((x) => x.dispose()), [d]);
}

export { useDisposables };

const BUILDING_COLORS = ["#E9DFCB", "#E8B48A", "#C9D6DE", "#F1D9AE", "#D8C3A5", "#B9C7CF", "#EBCBA4"];

/** Street scene: sidewalk, kerb, road, buildings on both sides, the studio façade, trees, planters, a banner lamp. */
export default function Street({ mobile }: { mobile: boolean }) {
  const d = useDisposables();
  useDisposeAll(d);
  const W = cine.scene3d.world;

  const mats = useMemo(() => {
    const paving = d.add(new THREE.MeshStandardMaterial({ map: d.add(pavingTexture([W.facadeX / 1.2, 130 / 1.2])), roughness: 0.92 }));
    const road = d.add(new THREE.MeshStandardMaterial({ map: d.add(asphaltTexture([3, 22])), roughness: 0.95 }));
    const farWalk = d.add(new THREE.MeshStandardMaterial({ map: d.add(pavingTexture([3.5 / 1.2, 130 / 1.2])), roughness: 0.92 }));
    const kerb = d.add(new THREE.MeshStandardMaterial({ color: "#BDB4A6", roughness: 0.85 }));
    const paint = d.add(new THREE.MeshStandardMaterial({ color: "#EFE9DC", roughness: 0.7 }));
    const stucco = d.add(new THREE.MeshStandardMaterial({ map: d.add(plasterTexture("#EADFCB", [2, 2], 3)), roughness: 0.9 }));
    const frame = d.add(new THREE.MeshStandardMaterial({ color: "#2F3B3A", roughness: 0.5, metalness: 0.3 }));
    const teal = d.add(new THREE.MeshStandardMaterial({ color: "#2F6F6B", roughness: 0.6 }));
    const glass = d.add(new THREE.MeshPhysicalMaterial({ color: "#CFE2F1", roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, envMapIntensity: 1.6, depthWrite: false }));
    const concrete = d.add(new THREE.MeshStandardMaterial({ color: "#C9C2B6", roughness: 0.95 }));
    const bark = d.add(new THREE.MeshStandardMaterial({ color: "#5B4230", roughness: 0.95 }));
    const canopy = d.add(withSway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 0.012, 3));
    const leafAtlas = d.add(new THREE.CanvasTexture(paintLeafAtlas(512)));
    leafAtlas.colorSpace = THREE.SRGBColorSpace;
    leafAtlas.anisotropy = 4;
    // Leaf cards: white-ish atlas multiplied by per-card tint; alpha-tested so shadows are dappled.
    const leafCard = d.add(withSway(new THREE.MeshStandardMaterial({ map: leafAtlas, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 }), 0.012, 3));
    const bush = d.add(withSway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 0.02, 0.4));
    const metal = d.add(new THREE.MeshStandardMaterial({ color: "#2B2F33", roughness: 0.4, metalness: 0.7 }));
    const banner = d.add(new THREE.MeshStandardMaterial({ map: d.add(bannerTexture()), roughness: 0.8, side: THREE.DoubleSide }));
    const sign = d.add(new THREE.MeshStandardMaterial({ map: d.add(signTexture("STUDIO")), roughness: 0.6 }));
    // Physically based detail: bumps and roughness variation instead of flat colour.
    const k = surfaceKit(d);
    k.fromMap(paving, { strength: 3, blur: 1, roughness: 0.85, roughnessRange: 0.3 });
    k.fromMap(farWalk, { strength: 3, blur: 1, roughness: 0.85, roughnessRange: 0.3 });
    k.fromMap(road, { strength: 2.2, blur: 0, roughness: 0.9, roughnessRange: 0.2 });
    k.fromMap(stucco, { strength: 2.5, blur: 2, roughness: 0.9, roughnessRange: 0.15 });
    k.micro(kerb, "concrete", 0.6, 0.8);
    k.micro(concrete, "concrete", 0.6, 0.8);
    k.micro(paint, "plaster", 0.5, 0.4);
    k.micro(frame, "metal", 0.4, 0.25);
    k.micro(teal, "plaster", 0.4, 0.25);
    k.micro(bark, "leather", 0.35, 1.2);
    k.micro(metal, "metal", 0.4, 0.3);
    // Photo-scanned PBR sets (world-space triplanar) replace the procedural surfaces once loaded.
    applyTriplanar(paving, "paving");
    applyTriplanar(farWalk, "paving");
    applyTriplanar(road, "asphalt", { tint: "#B8B8B8" });
    applyTriplanar(stucco, "stucco", { tint: "#F2E6D0" });
    applyTriplanar(kerb, "concrete", { scale: 1.5 });
    applyTriplanar(concrete, "concrete", { scale: 1.5 });
    return { paving, road, farWalk, kerb, paint, stucco, frame, teal, glass, concrete, bark, canopy, leafCard, bush, metal, banner, sign };
  }, [d, W.facadeX]);

  const boxGeo = useMemo(() => d.add(new THREE.BoxGeometry(1, 1, 1)), [d]);

  // Buildings: [x center, z center, width x, depth z, height, face(+1 → faces +x / −1 → faces −x)].
  const buildings = useMemo(() => {
    const r = rng(9);
    const list: { pos: THREE.Vector3; size: THREE.Vector3; face: 1 | -1; mats: THREE.Material[] }[] = [];
    const add = (xFace: number, face: 1 | -1, z0: number, z1: number, h: number, i: number) => {
      const depth = 10;
      const width = z0 - z1;
      const color = BUILDING_COLORS[i % BUILDING_COLORS.length];
      const front = d.add(new THREE.MeshStandardMaterial({ map: d.add(facadeTexture(width, h, color, 100 + i, { groundShop: r() < 0.5 })), roughness: 0.85 }));
      const plain = d.add(new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
      // Dark window panes come out smooth (reflect the sky); walls stay matte.
      surfaceKit(d).fromMap(front, { strength: 0.7, blur: 2, roughness: 0.8, roughnessRange: -0.35, maxSize: 512 });
      surfaceKit(d).micro(plain, "plaster", 1.2, 0.5);
      applyTriplanar(plain, "stucco", { tint: new THREE.Color(color).multiplyScalar(1.12) });
      const ms = [plain, plain, plain, plain, plain, plain];
      ms[face > 0 ? 0 : 1] = front;
      list.push({ pos: new THREE.Vector3(xFace - (face * depth) / 2, h / 2, (z0 + z1) / 2), size: new THREE.Vector3(depth, h, width), face, mats: ms });
    };
    // Across the road (face +x).
    let z = 30;
    let i = 0;
    while (z > -130) {
      const w = 9 + r() * 9;
      add(-12.5, 1, z, z - w, 7 + r() * 9, i++);
      z -= w + 0.2;
    }
    // Right side neighbours (face −x), leaving the studio span free.
    z = 30;
    while (z > W.facadeTo + 0.01) {
      const w = Math.min(9 + r() * 6, z - W.facadeTo);
      add(W.facadeX, -1, z, z - w, 10 + r() * 8, i++);
      z -= w;
    }
    z = W.facadeFrom;
    while (z > -130) {
      const w = 9 + r() * 9;
      add(W.facadeX, -1, z, z - w, 9 + r() * 12, i++);
      z -= w + 0.15;
    }
    return list;
  }, [d, W.facadeTo, W.facadeFrom, W.facadeX]);

  // Studio façade built from boxes around real openings (door + windows), so light and camera pass through.
  const facade = useMemo(() => {
    const x = W.facadeX + W.facadeThickness / 2;
    const t = W.facadeThickness;
    const lowTop = cine.scene3d.world.officeHeight;
    type Opening = [number, number, number, number];
    const door: Opening = [W.doorZ + W.doorWidth / 2, W.doorZ - W.doorWidth / 2, 0, W.doorHeight];
    const openings: Opening[] = [...W.windows.map(([a, b]): Opening => [Math.max(a, b), Math.min(a, b), W.windowSill, W.windowTop]), door].sort((p, q) => q[0] - p[0]);
    const solid: Box[] = [];
    let z = W.facadeTo;
    for (const [zTop, zBot, y0, y1] of openings) {
      if (z > zTop) solid.push({ size: [t, lowTop, z - zTop], pos: [x, lowTop / 2, (z + zTop) / 2] });
      const w = zTop - zBot;
      if (y0 > 0) solid.push({ size: [t, y0, w], pos: [x, y0 / 2, (zTop + zBot) / 2] });
      solid.push({ size: [t, lowTop - y1, w], pos: [x, (lowTop + y1) / 2, (zTop + zBot) / 2] });
      z = zBot;
    }
    if (z > W.facadeFrom) solid.push({ size: [t, lowTop, z - W.facadeFrom], pos: [x, lowTop / 2, (z + W.facadeFrom) / 2] });
    const upperH = W.facadeHeight - lowTop;
    const span = W.facadeTo - W.facadeFrom;
    const upperFront = d.add(new THREE.MeshStandardMaterial({ map: d.add(facadeTexture(span, upperH, "#EADFCB", 7)), roughness: 0.88 }));
    surfaceKit(d).fromMap(upperFront, { strength: 0.7, blur: 2, roughness: 0.8, roughnessRange: -0.35, maxSize: 1024 });
    const upperMats = [mats.stucco, upperFront, mats.stucco, mats.stucco, mats.stucco, mats.stucco];
    return { solid, openings, upper: { size: [t + 0.02, upperH, span] as [number, number, number], pos: [x, lowTop + upperH / 2, (W.facadeTo + W.facadeFrom) / 2] as [number, number, number], mats: upperMats } };
  }, [d, mats.stucco, W]);

  const trees = useMemo(() => {
    const variants = [0, 1, 2].map((i) => {
      const g = treeGeometry(40 + i, 6.2 + i * 0.6, mobile ? 1800 : 3800);
      return { trunk: d.add(g.trunk), canopy: d.add(g.canopy), leaves: d.add(g.leaves) };
    });
    const r = rng(3);
    return W.treeZ.slice(0, mobile ? 5 : W.treeZ.length).map((z, i) => ({ z, v: variants[i % 3], rot: r() * Math.PI * 2, s: 0.9 + r() * 0.25 }));
  }, [d, W.treeZ, mobile]);

  const bushes = useMemo(() => [0, 1, 2].map((i) => d.add(bushGeometry(60 + i, 1.1))), [d]);
  const planters = [-2.8, -16.8, -21, -26.5];
  const dashes = useMemo(() => Array.from({ length: 26 }, (_, i) => 30 - i * 6), []);

  return (
    <group>
      {/* Ground */}
      <mesh rotation-x={-Math.PI / 2} position={[(W.kerbX + W.facadeX) / 2, 0, -35]} receiveShadow material={mats.paving}>
        <planeGeometry args={[W.facadeX - W.kerbX, 130]} />
      </mesh>
      <mesh position={[0.06, -0.07, -35]} receiveShadow castShadow material={mats.kerb} geometry={boxGeo} scale={[0.28, 0.14, 130]} />
      <mesh rotation-x={-Math.PI / 2} position={[W.roadFrom / 2 - 0.04, -0.14, -35]} receiveShadow material={mats.road}>
        <planeGeometry args={[-W.roadFrom - 0.1, 130]} />
      </mesh>
      {dashes.map((z) => (
        <mesh key={z} position={[W.roadFrom / 2, -0.135, z]} rotation-x={-Math.PI / 2} material={mats.paint} receiveShadow>
          <planeGeometry args={[0.14, 3]} />
        </mesh>
      ))}
      <mesh rotation-x={-Math.PI / 2} position={[-10.75, 0, -35]} receiveShadow material={mats.farWalk}>
        <planeGeometry args={[3.5, 130]} />
      </mesh>
      <mesh position={[W.roadFrom - 0.06, -0.07, -35]} receiveShadow material={mats.kerb} geometry={boxGeo} scale={[0.28, 0.14, 130]} />

      {/* Buildings */}
      {buildings.map((b, i) => (
        <mesh key={i} position={b.pos} scale={b.size} geometry={boxGeo} material={b.mats} castShadow receiveShadow />
      ))}

      {/* Studio façade */}
      {facade.solid.map((b, i) => (
        <mesh key={i} position={b.pos} scale={b.size} geometry={boxGeo} material={mats.stucco} castShadow receiveShadow />
      ))}
      <mesh position={facade.upper.pos} scale={facade.upper.size} geometry={boxGeo} material={facade.upper.mats} castShadow receiveShadow />
      {facade.openings.map(([zTop, zBot, y0, y1], i) => {
        const isDoor = y0 === 0;
        const x = W.facadeX + 0.02;
        const w = zTop - zBot;
        const h = y1 - y0;
        const zc = (zTop + zBot) / 2;
        return (
          <group key={i}>
            {/* Frame */}
            <mesh position={[x, y1 + 0.04, zc]} scale={[0.12, 0.08, w + 0.16]} geometry={boxGeo} material={mats.frame} castShadow />
            <mesh position={[x, y0 + h / 2, zTop + 0.04]} scale={[0.12, h, 0.08]} geometry={boxGeo} material={mats.frame} castShadow />
            <mesh position={[x, y0 + h / 2, zBot - 0.04]} scale={[0.12, h, 0.08]} geometry={boxGeo} material={mats.frame} castShadow />
            {!isDoor && (
              <>
                <mesh position={[x - 0.02, y0 - 0.04, zc]} scale={[0.2, 0.08, w + 0.2]} geometry={boxGeo} material={mats.concrete} castShadow receiveShadow />
                {Array.from({ length: Math.max(1, Math.round(w / 1.4) - 1) }, (_, k) => {
                  const n = Math.max(1, Math.round(w / 1.4));
                  return <mesh key={k} position={[x, y0 + h / 2, zBot + (w * (k + 1)) / n]} scale={[0.06, h, 0.05]} geometry={boxGeo} material={mats.frame} castShadow />;
                })}
                <mesh position={[x, y0 + h * 0.72, zc]} scale={[0.06, 0.05, w]} geometry={boxGeo} material={mats.frame} castShadow />
                <mesh position={[x, y0 + h / 2, zc]} rotation-y={-Math.PI / 2} material={mats.glass}>
                  <planeGeometry args={[w, h]} />
                </mesh>
              </>
            )}
            {isDoor && (
              <>
                {/* Double doors folded open outward, flat against the façade (clear of the camera's path) */}
                <group position={[W.facadeX - 0.06, 0, zTop + 0.06]} rotation-y={Math.PI}>
                  <mesh position={[0, h / 2, -w / 4]} scale={[0.05, h, w / 2]} geometry={boxGeo} material={mats.teal} castShadow />
                </group>
                <group position={[W.facadeX - 0.06, 0, zBot - 0.06]} rotation-y={Math.PI}>
                  <mesh position={[0, h / 2, w / 4]} scale={[0.05, h, w / 2]} geometry={boxGeo} material={mats.teal} castShadow />
                </group>
                {/* Awning and sign */}
                <mesh position={[W.facadeX - 0.5, y1 + 0.34, zc]} rotation-z={-0.28} scale={[1.05, 0.06, w + 0.9]} geometry={boxGeo} material={mats.teal} castShadow receiveShadow />
                <mesh position={[W.facadeX - 0.02, y1 + 0.8, zc]} rotation-y={-Math.PI / 2} material={mats.sign}>
                  <planeGeometry args={[2.4, 0.45]} />
                </mesh>
                <mesh position={[W.facadeX - 0.05, 0.02, zc]} scale={[0.5, 0.04, w + 0.3]} geometry={boxGeo} material={mats.concrete} receiveShadow />
              </>
            )}
          </group>
        );
      })}

      {/* Trees along the kerb */}
      {trees.map((t, i) => (
        <group key={i} position={[W.treeX, 0, t.z]} rotation-y={t.rot} scale={t.s}>
          <mesh geometry={t.v.trunk} material={mats.bark} castShadow receiveShadow />
          <mesh geometry={t.v.canopy} material={mats.canopy} castShadow receiveShadow />
          <mesh geometry={t.v.leaves} material={mats.leafCard} castShadow receiveShadow />
          <mesh position={[0, 0.005, 0]} rotation-x={-Math.PI / 2} material={mats.kerb} receiveShadow>
            <ringGeometry args={[0.25, 0.6, 24]} />
          </mesh>
        </group>
      ))}

      {/* Planters with bushes */}
      {planters.map((z, i) => (
        <group key={z} position={[W.facadeX - 0.55, 0, z]}>
          <mesh position={[0, 0.28, 0]} scale={[0.7, 0.56, 1.6]} geometry={boxGeo} material={mats.concrete} castShadow receiveShadow />
          <mesh position={[0, 0.5, 0]} geometry={bushes[i % 3]} material={mats.bush} castShadow receiveShadow scale={[0.7, 0.8, 1.2]} />
        </group>
      ))}

      {/* Lamp posts with navy banners */}
      {[-13.5, -31].map((z) => (
        <group key={z} position={[0.45, 0, z]}>
          <mesh position={[0, 2.5, 0]} material={mats.metal} castShadow>
            <cylinderGeometry args={[0.05, 0.07, 5, 10]} />
          </mesh>
          <mesh position={[0.25, 5.0, 0]} rotation-z={Math.PI / 2} material={mats.metal} castShadow>
            <cylinderGeometry args={[0.03, 0.03, 0.5, 8]} />
          </mesh>
          <mesh position={[0.45, 4.9, 0]} material={mats.metal} castShadow>
            <coneGeometry args={[0.16, 0.22, 12]} />
          </mesh>
          <mesh position={[0.32, 3.55, 0.02]} material={mats.banner} castShadow>
            <planeGeometry args={[0.55, 1.3]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
