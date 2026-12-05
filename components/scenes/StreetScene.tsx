"use client";

import type * as THREE from "three";
import { SkyClouds } from "@/components/canvas/Clouds";
import PaintedLayer from "@/components/canvas/PaintedLayer";
import { streetLayers } from "@/lib/config/scenes";
import { layerKey } from "@/lib/assets";
import { frameState } from "@/lib/frameState";
import { shared } from "@/lib/uniforms";

const visibility: Record<string, () => number> = {
  doorglow: () => 1 - shared.uOfficeReveal.value,
  "trees-far": () => 1 - shared.uOfficeReveal.value,
  foreground: () => frameState.light.ring,
};

/** Golden-hour street: sky → far city → mid buildings → trees/facade → foreground leaves. */
export default function StreetScene({ layers, mobile }: { layers: Map<string, THREE.Texture>; mobile: boolean }) {
  return (
    <group>
      <SkyClouds position={[0, 28, -100]} size={[230, 46]} seed={1.7} renderOrder={1} />
      {streetLayers
        .filter((d) => !mobile || d.mobile)
        .map((d) => {
          const map = layers.get(layerKey(d));
          return map ? <PaintedLayer key={d.name} def={d} map={map} opacity={visibility[d.name]} /> : null;
        })}
    </group>
  );
}
