"use client";

import gsap from "gsap";
import { useEffect, useRef } from "react";
import { useTicker } from "@/hooks/useTicker";
import { experience, experienceYears } from "@/data/experience";
import { cine } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";
import { clamp } from "@/lib/math";
import { useStore } from "@/lib/store";

/** Pinned experience panel: items reveal as each reaches its slot; the ink line is scrubbed by progress. */
export default function ExperienceTimeline() {
  const active = useStore((st) => st.activeItem);
  const panel = useRef<HTMLElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const items = useRef<(HTMLLIElement | null)[]>([]);
  const revealed = useRef<boolean[]>(experience.map(() => false));

  useEffect(() => {
    const T = cine.text;
    items.current.forEach((el, i) => {
      if (!el) return;
      const shouldShow = i <= active;
      const opacity = i === active ? 1 : shouldShow ? T.itemDimOpacity : 0;
      if (shouldShow && !revealed.current[i]) {
        revealed.current[i] = true;
        gsap.fromTo(el, { y: T.itemRisePx, opacity: 0 }, { y: 0, opacity, duration: T.itemDuration, ease: "power3.out", overwrite: true });
      } else if (!shouldShow && revealed.current[i]) {
        revealed.current[i] = false;
        gsap.to(el, { y: T.itemRisePx, opacity: 0, duration: T.itemDuration * 0.6, ease: "power3.in", overwrite: true });
      } else if (shouldShow) {
        gsap.to(el, { opacity, duration: T.itemDuration, ease: "power3.out", overwrite: true });
      }
    });
  }, [active]);

  useTicker(() => {
    const p = panel.current;
    const d = frameState.director;
    if (!p || !d) return;
    const o = frameState.light.panel;
    p.style.opacity = String(o);
    p.style.visibility = o < 0.01 ? "hidden" : "visible";
    p.style.pointerEvents = o > 0.5 ? "auto" : "none";
    const exp = d.seg.experience;
    const k = clamp((useStore.getState().s - exp.start) / (exp.end - exp.start));
    if (line.current) line.current.style.transform = `scaleY(${k})`;
  });

  return (
    <section ref={panel} className="experience-panel absolute z-20" style={{ opacity: 0, visibility: "hidden" }} aria-label="Experience">
      <p className="label mb-3 opacity-70">02 — {experienceYears} years · UI/UX design</p>
      <h2 className="font-display text-5xl leading-none tracking-[-0.02em] md:text-7xl">Experience</h2>
      <div className="relative mt-8 pl-7">
        <span className="absolute left-0 top-1 block h-[calc(100%-8px)] w-px bg-[var(--ink)]/15" />
        <span ref={line} className="absolute left-0 top-1 block h-[calc(100%-8px)] w-px origin-top bg-[var(--ink)]" style={{ transform: "scaleY(0)" }} />
        <ol className="space-y-7">
          {experience.map((item, i) => (
            <li key={item.company} ref={(el) => void (items.current[i] = el)} className="relative opacity-0">
              <span className="absolute -left-[31px] top-1.5 block h-2 w-2 rounded-full border border-[var(--ink)] bg-[var(--paper)]" />
              <p className="label">
                {item.from} — {item.to} · {item.company}
              </p>
              <h3 className="mt-1 font-display text-2xl md:text-3xl">{item.role}</h3>
              <ul className="mt-2 max-w-md space-y-1 text-[13px] leading-relaxed text-[var(--ink)]/80">
                {item.points.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {item.tags.map((t) => (
                  <span key={t} className="rounded-full border border-[var(--ink)]/40 px-2 py-0.5 font-body text-[10px] uppercase tracking-[0.14em]">
                    {t}
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
