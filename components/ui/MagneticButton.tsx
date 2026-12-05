"use client";

import gsap from "gsap";
import { useEffect, useRef } from "react";
import { cine } from "@/lib/config/cinematics";

interface Props {
  children: React.ReactNode;
  href?: string;
  label?: string;
  className?: string;
  onClick?: () => void;
}

/** Pulls toward the cursor (0.3) within 80 px and springs back with elastic.out(1, 0.4). */
export default function MagneticButton({ children, href, label, className = "", onClick }: Props) {
  const ref = useRef<HTMLAnchorElement & HTMLButtonElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(pointer: coarse)").matches) return;
    const m = cine.pointer.magnetic;
    const xTo = gsap.quickTo(el, "x", { duration: 0.35, ease: "power3.out" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.35, ease: "power3.out" });
    let inside = false;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const near = Math.hypot(dx, dy) < m.radius + Math.max(r.width, r.height) / 2;
      if (near) {
        inside = true;
        xTo(dx * m.pull);
        yTo(dy * m.pull);
      } else if (inside) {
        inside = false;
        gsap.to(el, { x: 0, y: 0, duration: m.returnSeconds, ease: `elastic.out(${m.elasticAmplitude}, ${m.elasticPeriod})`, overwrite: true });
      }
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      gsap.killTweensOf(el);
    };
  }, []);

  const cls = `label inline-block rounded-full border border-current px-3 py-1.5 ${className}`;
  if (href) {
    return (
      <a ref={ref} href={href} className={cls} data-cursor={label ?? "VIEW"} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
        {children}
      </a>
    );
  }
  return (
    <button ref={ref} type="button" className={cls} data-cursor={label ?? "VIEW"} onClick={onClick}>
      {children}
    </button>
  );
}
