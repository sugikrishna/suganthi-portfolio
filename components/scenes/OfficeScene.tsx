"use client";

import type * as THREE from "three";
import { SkyClouds } from "@/components/canvas/Clouds";
import LightShafts from "@/components/canvas/LightShafts";
import PaintedLayer from "@/components/canvas/PaintedLayer";
import { cine } from "@/lib/config/cinematics";
import { officeLayers } from "@/lib/config/scenes";
import { layerKey } from "@/lib/assets";
import { shared } from "@/lib/uniforms";

const reveal = () => shared.uOfficeReveal.value;

/** Sunlit office interior, revealed as the camera passes the doorway. */
export default function OfficeScene({ layers, mobile }: { layers: Map<string, THREE.Texture>; mobile: boolean }) {
  return (
    <group position={cine.world.officeOrigin}>
      <SkyClouds position={[0, 5, -15]} size={[40, 9]} seed={4.2} renderOrder={20} opacity={reveal} />
      {officeLayers
        .filter((d) => !mobile || d.mobile)
        .map((d) => {
          const map = layers.get(layerKey(d));
          return map ? <PaintedLayer key={d.name} def={d} map={map} opacity={reveal} /> : null;
        })}
      <LightShafts />
    </group>
  );
}
