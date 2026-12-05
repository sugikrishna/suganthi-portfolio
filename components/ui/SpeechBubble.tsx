"use client";

import gsap from "gsap";
import { useEffect, useRef } from "react";
import { useTicker } from "@/hooks/useTicker";
import { cine } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";
import { useStore } from "@/lib/store";

/** Hand-drawn "Hi 👋" bubble: ink stroke draws on (0.5 s), then scales 0.8 → 1 with back.out(2). */
export default function SpeechBubble() {
  const show = useStore((st) => st.bubble);
  const root = useRef<HTMLDivElement>(null);
  const path = useRef<SVGPathElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  useTicker(() => {
    const a = anchor.current;
    if (a) a.style.transform = `translate3d(${frameState.bubbleScreen.x.toFixed(1)}px, ${frameState.bubbleScreen.y.toFixed(1)}px, 0) translate(0, -100%)`;
  });

  useEffect(() => {
    const el = root.current;
    const p = path.current;
    const t = text.current;
    if (!el || !p || !t) return;
    const len = p.getTotalLength();
    const T = cine.text;
    gsap.killTweensOf([el, p, t]);
    if (show) {
      gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
      gsap.set(el, { opacity: 1, scale: T.bubbleScaleFrom, transformOrigin: "0% 100%" });
      gsap.set(t, { opacity: 0 });
      gsap
        .timeline()
        .to(p, { strokeDashoffset: 0, duration: T.bubbleDrawSeconds, ease: "power2.inOut" })
        .to(el, { scale: 1, duration: 0.6, ease: `back.out(${T.bubbleBackOut})` })
        .to(t, { opacity: 1, duration: 0.3, ease: "power2.out" }, "<");
    } else {
      gsap.to(el, { opacity: 0, scale: 0.9, duration: 0.35, ease: "power2.in" });
    }
  }, [show]);

  return (
    <div ref={anchor} className="pointer-events-none fixed left-0 top-0 z-20">
    <div ref={root} className="relative h-[86px] w-[120px] opacity-0">
      <svg viewBox="0 0 120 86" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        <path
          ref={path}
          d="M14 58 C4 44 6 18 30 10 C52 2 88 4 104 16 C118 28 114 52 96 60 C80 68 54 68 38 64 L18 80 L24 60 C20 60 16 60 14 58 Z"
          fill="#EFE9DC"
          fillOpacity="0.92"
          stroke="#1B1A17"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span ref={text} className="absolute inset-x-0 top-[22px] text-center font-display text-3xl font-bold text-[#1B1A17]">
        Hi 👋
      </span>
    </div>
    </div>
  );
}
