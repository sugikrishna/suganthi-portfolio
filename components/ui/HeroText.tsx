"use client";

import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useTicker } from "@/hooks/useTicker";
import { profile } from "@/data/profile";
import { cine } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";
import { useStore } from "@/lib/store";

const EXPO_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** Name (letter-by-letter blur-to-sharp), typed role line with caret, italic intro. */
export default function HeroText() {
  const phase = useStore((st) => st.phase);
  const reduced = useStore((st) => st.reducedMotion);
  const show = phase === "ready" || phase === "dissolving";
  const root = useRef<HTMLDivElement>(null);
  const letters = useRef<(HTMLSpanElement | null)[]>([]);
  const centres = useRef<{ x: number; y: number }[]>([]);
  const offsets = useRef<{ y: number; r: number }[]>([]);
  const mouse = useRef({ x: -9999, y: -9999 });
  const role = `${profile.role} · Based in ${profile.city}`.toUpperCase();
  const [typed, setTyped] = useState(0);
  const T = cine.text;
  const nameStart = (phase === "dissolving" ? T.dissolveSeconds : 0) + T.nameDelay;

  useEffect(() => {
    if (!show) return;
    const startAfter = (nameStart + T.nameDuration * 0.6) * 1000;
    let i = 0;
    let id = 0;
    const kick = window.setTimeout(() => {
      id = window.setInterval(() => {
        i += 1;
        setTyped(i);
        if (i >= role.length) window.clearInterval(id);
      }, T.roleCharMs);
    }, startAfter);
    return () => {
      window.clearTimeout(kick);
      window.clearInterval(id);
    };
    // Typing starts once per reveal.
  }, [show, role.length, nameStart, T.nameDuration, T.roleCharMs]);

  useEffect(() => {
    const measure = () => {
      centres.current = letters.current.map((el) => {
        if (!el) return { x: -9999, y: -9999 };
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
    };
    const onMove = (e: PointerEvent) => {
      mouse.current = { x: e.clientX, y: e.clientY };
    };
    const t = window.setTimeout(measure, 1600);
    window.addEventListener("resize", measure);
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", measure);
      window.removeEventListener("pointermove", onMove);
    };
  }, [show]);

  useTicker(() => {
    const el = root.current;
    if (!el) return;
    const o = frameState.light.heroText;
    el.style.opacity = String(o);
    el.style.transform = `translate3d(0, ${(1 - o) * -40}px, 0)`;
    el.style.visibility = o < 0.01 ? "hidden" : "visible";
    if (centres.current.length === 0) return;
    const L = cine.pointer.letters;
    letters.current.forEach((span, i) => {
      if (!span) return;
      const c = centres.current[i];
      const dx = mouse.current.x - c.x;
      const dy = mouse.current.y - c.y;
      const d = Math.hypot(dx, dy);
      const k = d < L.radius ? 1 - d / L.radius : 0;
      const cur = offsets.current[i] ?? { y: 0, r: 0 };
      cur.y += (-L.rise * k - cur.y) * L.damp;
      cur.r += (Math.sign(dx || 1) * -L.tiltDeg * k - cur.r) * L.damp;
      offsets.current[i] = cur;
      span.style.transform = `translate3d(0, ${cur.y.toFixed(2)}px, 0) rotate(${cur.r.toFixed(2)}deg)`;
    });
  });

  const chars = profile.name.split("");
  return (
    <div ref={root} className="hero-text scene-overlay pointer-events-auto absolute z-20">
      <h1 className="font-display font-extrabold leading-[0.9] tracking-[-0.035em] text-[var(--ink)]" aria-label={profile.name}>
        {chars.map((ch, i) => (
          <motion.span
            key={i}
            className="inline-block"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: `${T.nameRisePct}%`, filter: `blur(${T.nameBlurPx}px)` }}
            animate={show ? (reduced ? { opacity: 1 } : { opacity: 1, y: "0%", filter: "blur(0px)" }) : undefined}
            transition={{ duration: T.nameDuration, ease: EXPO_OUT, delay: nameStart + i * T.nameStagger }}
            aria-hidden
          >
            <span ref={(el) => void (letters.current[i] = el)} className="inline-block will-change-transform">
              {ch === " " ? " " : ch}
            </span>
          </motion.span>
        ))}
      </h1>
      <p className="label mt-5 min-h-4">
        {role.slice(0, typed)}
        <span className="caret">▍</span>
      </p>
      <motion.p
        className="mt-4 max-w-sm font-display text-xl font-medium leading-snug text-[var(--ink)]/85 md:text-2xl"
        initial={{ opacity: 0, y: 12 }}
        animate={show ? { opacity: 1, y: 0 } : undefined}
        transition={{ duration: 1, ease: EXPO_OUT, delay: nameStart + T.nameDuration * 0.8 }}
      >
        {profile.intro}
      </motion.p>
    </div>
  );
}
