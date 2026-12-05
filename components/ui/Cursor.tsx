"use client";

import { useEffect, useRef, useState } from "react";
import { useTicker } from "@/hooks/useTicker";
import { cine } from "@/lib/config/cinematics";

/** 8 px ink dot (instant) + 34 px ring (lerp 0.15), difference blend; grows to 64 px with a label on links. */
export default function Cursor() {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const target = useRef({ x: -100, y: -100 });
  const pos = useRef({ x: -100, y: -100 });
  const size = useRef(cine.pointer.cursor.ring);
  const hover = useRef<string | null>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)").matches;
    const t = window.setTimeout(() => setEnabled(fine), 0);
    if (!fine) return () => window.clearTimeout(t);
    document.documentElement.classList.add("has-custom-cursor");
    const onMove = (e: PointerEvent) => {
      target.current = { x: e.clientX, y: e.clientY };
      if (dot.current) dot.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>("a, button, [data-cursor]");
      hover.current = el ? (el.dataset.cursor ?? "VIEW") : null;
      if (labelRef.current) labelRef.current.textContent = hover.current ?? "";
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.classList.remove("has-custom-cursor");
    };
  }, []);

  useTicker(() => {
    const r = ring.current;
    if (!r) return;
    const c = cine.pointer.cursor;
    pos.current.x += (target.current.x - pos.current.x) * c.lerp;
    pos.current.y += (target.current.y - pos.current.y) * c.lerp;
    const want = hover.current ? c.ringHover : c.ring;
    size.current += (want - size.current) * c.lerp;
    r.style.transform = `translate3d(${pos.current.x}px, ${pos.current.y}px, 0) translate(-50%, -50%)`;
    r.style.width = `${size.current}px`;
    r.style.height = `${size.current}px`;
    if (labelRef.current) labelRef.current.style.opacity = hover.current ? "1" : "0";
  });

  if (!enabled) return null;
  const c = cine.pointer.cursor;
  return (
    <div className="pointer-events-none fixed inset-0 z-[80]" style={{ mixBlendMode: "difference" }} aria-hidden>
      <div ref={dot} className="absolute left-0 top-0 rounded-full bg-[#EFE9DC]" style={{ width: c.dot, height: c.dot }} />
      <div ref={ring} className="absolute left-0 top-0 flex items-center justify-center rounded-full border border-[#EFE9DC]" style={{ width: c.ring, height: c.ring }}>
        <span ref={labelRef} className="font-body text-[9px] uppercase tracking-[0.18em] text-[#EFE9DC] transition-opacity" />
      </div>
    </div>
  );
}
