"use client";

import { Html, Line } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Director } from "@/lib/director";
import { frameState } from "@/lib/frameState";
import { useStore } from "@/lib/store";

/** Lightweight perf HUD (r3f-perf's bundled font breaks Turbopack dev in Next 16). */
export function PerfHud() {
  const gl = useThree((st) => st.gl);
  const el = useRef<HTMLPreElement>(null);
  const acc = useRef({ frames: 0, time: 0, worst: 0 });
  // The post chain renders several passes; count the whole frame instead of only the last pass.
  useEffect(() => {
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = true;
    };
  }, [gl]);
  // Runs first each frame: gl.info still holds the totals of the previous full frame.
  useFrame((_, dt) => {
    const a = acc.current;
    a.frames += 1;
    a.time += dt;
    a.worst = Math.max(a.worst, dt);
    const i = gl.info;
    if (a.time < 0.5 || !el.current) {
      i.reset();
      return;
    }
    el.current.textContent = `fps ${(a.frames / a.time).toFixed(0)}  worst ${(a.worst * 1000).toFixed(1)}ms\ncalls ${i.render.calls}  tris ${i.render.triangles}\ntex ${i.memory.textures}  geo ${i.memory.geometries}  dpr ${gl.getPixelRatio().toFixed(2)}`;
    a.frames = 0;
    a.time = 0;
    a.worst = 0;
    i.reset();
  }, -100);
  return (
    <Html fullscreen style={{ pointerEvents: "none" }} zIndexRange={[95, 90]}>
      <pre ref={el} className="fixed bottom-14 right-4 rounded bg-black/80 p-2 font-mono text-[11px] leading-4 text-emerald-300" />
    </Html>
  );
}

/** ?debug=1: perf HUD and the camera (red) / lookAt (blue) curves drawn as lines. */
export default function DebugCanvas() {
  const configVersion = useStore((st) => st.configVersion);
  const [director, setDirector] = useState<Director | null>(null);
  useFrame(() => {
    if (frameState.director !== director) setDirector(frameState.director);
  });
  const lines = useMemo(() => (director && configVersion >= 0 ? director.debugLines() : null), [director, configVersion]);
  return (
    <>
      <PerfHud />
      {lines && (
        <>
          <Line points={lines.pos} color="#ff3b6b" lineWidth={2} depthTest={false} renderOrder={500} />
          <Line points={lines.look} color="#2b7bff" lineWidth={2} depthTest={false} renderOrder={500} />
        </>
      )}
    </>
  );
}
