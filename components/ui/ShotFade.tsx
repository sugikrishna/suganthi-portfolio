"use client";

import gsap from "gsap";
import { useRef } from "react";
import { useTicker } from "@/hooks/useTicker";
import { frameState } from "@/lib/frameState";
import { useStore } from "@/lib/store";

/** prefers-reduced-motion: a soft paper crossfade whenever the shot jumps to the next rest point. */
export default function ShotFade() {
  const reduced = useStore((st) => st.reducedMotion);
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<number | null>(null);
  useTicker(() => {
    if (!reduced || !ref.current) return;
    if (last.current !== null && last.current !== frameState.s) {
      gsap.fromTo(ref.current, { opacity: 0.85 }, { opacity: 0, duration: 0.6, ease: "power2.out", overwrite: true });
    }
    last.current = frameState.s;
  });
  if (!reduced) return null;
  return <div ref={ref} className="pointer-events-none fixed inset-0 z-30 bg-[var(--paper)] opacity-0" aria-hidden />;
}
