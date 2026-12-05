"use client";

import { useEffect, useRef, useState } from "react";
import MagneticButton from "@/components/ui/MagneticButton";
import { useTicker } from "@/hooks/useTicker";
import { profile } from "@/data/profile";
import { cine } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";
import { scrollToLabel } from "@/lib/timeline";
import { useStore } from "@/lib/store";

function useLocalTime(tz: string): string {
  const [time, setTime] = useState("");
  useEffect(() => {
    const fmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: tz });
    const tick = () => setTime(fmt.format(new Date()));
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 15000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [tz]);
  return time;
}

/** Shared chrome fade-in: 0.6 s after the dissolve, over 0.6 s. */
export function useChromeVisible(): boolean {
  const phase = useStore((st) => st.phase);
  return phase === "ready";
}

const initials = profile.name
  .split(" ")
  .map((p) => p[0])
  .join("");

export default function TopBar() {
  const visible = useChromeVisible();
  const time = useLocalTime(profile.timezone);
  const counter = useRef<HTMLSpanElement>(null);
  const style = {
    opacity: visible ? 1 : 0,
    transition: `opacity ${cine.text.chromeFadeSeconds}s ease ${cine.text.chromeDelay}s`,
  };

  useTicker(() => {
    const d = frameState.director;
    if (!d || !counter.current) return;
    const scene = frameState.s >= d.seg.settle.start ? "02" : "01";
    if (counter.current.textContent !== scene) counter.current.textContent = scene;
  });

  return (
    <>
      <header className="scene-overlay pointer-events-none fixed inset-x-0 top-0 z-40 flex items-start justify-between px-6 pt-6 md:px-10 md:pt-8" style={style}>
        <button type="button" onClick={() => scrollToLabel("hero")} className="pointer-events-auto flex items-center gap-3" data-cursor="TOP">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--ink)] font-display text-sm font-bold">{initials}</span>
          <span className="label hidden sm:inline">{profile.name}</span>
        </button>
        <nav className="pointer-events-auto hidden gap-10 md:flex">
          <ul className="space-y-1">
            <li>
              <button type="button" className="label hover:opacity-60" onClick={() => scrollToLabel("hero")} data-cursor="GO">
                Hello
              </button>
            </li>
            <li>
              <button type="button" className="label hover:opacity-60" onClick={() => scrollToLabel("exp-0")} data-cursor="GO">
                Experience
              </button>
            </li>
          </ul>
          <ul className="space-y-1">
            {profile.socials.map((s) => (
              <li key={s.label}>
                <a className="label hover:opacity-60" href={s.href} target={s.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" data-cursor="VIEW">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="pointer-events-auto flex items-center gap-2">
          <span className="label flex items-center gap-2 rounded-full border border-[var(--ink)] px-3 py-1.5">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--orange)]" />
            <span suppressHydrationWarning>{time || "--:--"}</span> · {profile.city}
          </span>
          <span className="hidden lg:inline">
            <MagneticButton href={profile.socials[profile.socials.length - 1].href} label="SAY HI">
              Contact
            </MagneticButton>
          </span>
        </div>
      </header>
      <div className="scene-overlay pointer-events-none fixed bottom-6 right-6 z-40 md:bottom-8 md:right-10" style={style}>
        <span className="label">
          <span ref={counter}>01</span> / 02
        </span>
      </div>
    </>
  );
}
