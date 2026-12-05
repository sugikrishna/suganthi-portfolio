"use client";

import { useRef } from "react";
import { useChromeVisible } from "@/components/ui/TopBar";
import { useTicker } from "@/hooks/useTicker";
import { frameState } from "@/lib/frameState";
import { cine } from "@/lib/config/cinematics";

/** "SCROLL TO WALK IN ↓" with a soft pulsing line; fades out as the walk begins. */
export default function ScrollHint() {
  const visible = useChromeVisible();
  const ref = useRef<HTMLDivElement>(null);
  useTicker(() => {
    if (ref.current) ref.current.style.opacity = String(frameState.light.hint);
  });
  return (
    <div className="scene-overlay pointer-events-none fixed bottom-6 left-6 z-40 md:bottom-8 md:left-10" style={{ opacity: visible ? 1 : 0, transition: `opacity ${cine.text.chromeFadeSeconds}s ease ${cine.text.chromeDelay}s` }}>
      <div ref={ref} className="flex items-center gap-3" data-cursor="SCROLL">
        <span className="relative block h-10 w-px overflow-hidden bg-[var(--ink)]/20">
          <span className="scroll-pulse absolute left-0 top-0 block h-4 w-px bg-[var(--ink)]" />
        </span>
        <span className="label">Scroll to walk in ↓</span>
      </div>
    </div>
  );
}
