"use client";

import { useEffect, useRef, useState } from "react";
import { cine } from "@/lib/config/cinematics";
import { selectLoadProgress, useStore } from "@/lib/store";

/** Longest we wait for loading before showing the scene anyway (seconds). */
const MAX_WAIT = 10;

/**
 * Replaces the old ASCII preloader: no counter or film. A plain cover in the page colour stays up
 * while the scene loads and compiles (so nothing pops in), then fades out as the intro starts.
 */
export default function ReadyGate() {
  const cover = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const started = performance.now();
    let raf = 0;
    const tick = () => {
      const st = useStore.getState();
      const waited = (performance.now() - started) / 1000;
      if (selectLoadProgress(st) >= 1 || waited > MAX_WAIT) {
        st.setPhase("ready");
        const el = cover.current;
        if (el) el.style.opacity = "0";
        window.setTimeout(() => setGone(true), 900);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (gone) return null;
  return (
    <div
      ref={cover}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[60]"
      style={{ background: cine.preloader.background, transition: "opacity 0.8s cubic-bezier(0.45, 0, 0.55, 1)" }}
    />
  );
}
