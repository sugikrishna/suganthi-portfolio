"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { cine } from "@/lib/config/cinematics";
import type { DepthClass, LayerDef } from "@/lib/config/scenes";
import { deg } from "@/lib/math";
import { paintedFragment, paintedVertex } from "@/lib/shaders";
import { shared } from "@/lib/uniforms";

const parallaxOf = (d: DepthClass): number => {
  const f = cine.pointer.layerFactors;
  return d === "sky" ? f.sky : d === "far" ? f.far : d === "mid" ? f.mid : d === "near" ? f.mid : f.foreground;
};
const hazeOf = (d: DepthClass): number => {
  const h = cine.light.haze;
  return d === "far" ? h.far : d === "mid" ? h.mid : 0;
};

export interface PaintedLayerProps {
  def: LayerDef;
  map: THREE.Texture;
  /** Called every frame to get the layer opacity (visibility windows). */
  opacity?: () => number;
}

/** A painted plane with wind sway, idle drift, light wrap, depth haze, parallax and key-light response. */
export default function PaintedLayer({ def, map, opacity }: PaintedLayerProps) {
  const mesh = useRef<THREE.Mesh>(null);
  const seg = def.segments ?? 1;
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(def.size[0], def.size[1], seg, seg);
    g.translate(0, def.size[1] / 2, 0);
    return g;
  }, [def.size, seg]);

  const material = useMemo(() => {
    const img = map.image as { width?: number; height?: number } | undefined;
    const w = img?.width ?? def.px[0];
    const h = img?.height ?? def.px[1];
    return new THREE.ShaderMaterial({
      vertexShader: paintedVertex,
      fragmentShader: paintedFragment,
      transparent: true,
      depthWrite: true,
      uniforms: {
        uMap: { value: map },
        uOpacity: { value: 1 },
        uHazeColor: { value: new THREE.Color(cine.light.skyFill).lerp(new THREE.Color("#F4DDBA"), 0.45) },
        uHaze: { value: hazeOf(def.depth) },
        uLightWrap: { value: def.scene === "street" ? 0.35 : 0.12 },
        uTexel: { value: new THREE.Vector2(1 / w, 1 / h) },
        uAmbientAmt: { value: def.scene === "street" ? 0.12 : 0.05 },
        uKeyAffect: { value: def.keyAffect ?? 0 },
        uSway: { value: def.sway ?? 0 },
        uSwayFreq: { value: cine.painted.swayFrequency },
        uDrift: { value: def.depth === "sky" ? 0 : cine.painted.idleDrift * (def.depth === "foreground" ? 1 : 0.5) },
        uSeed: { value: def.position[0] * 1.7 + def.position[2] * 0.3 },
        uParallax: { value: parallaxOf(def.depth) },
        uTime: shared.uTime,
        uPointerLayer: shared.uPointerLayer,
        uSunColor: shared.uSunColor,
        uRimDir: shared.uRimDir,
        uAmbient: shared.uAmbient,
        uKeyColor: shared.uKeyColor,
        uKeyLight: shared.uKeyLight,
      },
    });
  }, [map, def]);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const o = opacity ? opacity() : 1;
    material.uniforms.uOpacity.value = o;
    m.visible = o > 0.002;
  });

  const r = def.rotation ?? [0, 0, 0];
  return (
    <mesh
      ref={mesh}
      geometry={geometry}
      material={material}
      position={def.position}
      rotation={[deg(r[0]), deg(r[1]), deg(r[2])]}
      renderOrder={def.renderOrder}
      frustumCulled={def.sway ? false : true}
    />
  );
}
