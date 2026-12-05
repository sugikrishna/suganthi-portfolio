"use client";

import { Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useState } from "react";
import { PerfHud } from "@/components/canvas/DebugCanvas";
import { state3d } from "@/lib/three/state3d";
import type { Story } from "@/lib/three/story";

/** ?debug=1 in 3D: perf HUD, the character path (orange) and the camera path (red). */
export default function Debug3D() {
  const [story, setStory] = useState<Story | null>(null);
  useFrame(() => {
    if (state3d.story !== story) setStory(state3d.story);
  });
  const lines = useMemo(() => story?.debugLines() ?? null, [story]);
  return (
    <>
      <PerfHud />
      {lines && (
        <>
          <Line points={lines.path} color="#E07A3C" lineWidth={2} depthTest={false} renderOrder={500} />
          <Line points={lines.camera} color="#ff3b6b" lineWidth={2} depthTest={false} renderOrder={500} />
        </>
      )}
    </>
  );
}
