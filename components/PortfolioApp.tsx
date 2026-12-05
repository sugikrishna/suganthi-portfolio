"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import Cursor from "@/components/ui/Cursor";
import ExperienceTimeline from "@/components/ui/ExperienceTimeline";
import HeroText from "@/components/ui/HeroText";
import ReadyGate from "@/components/ui/ReadyGate";
import ScrollHint from "@/components/ui/ScrollHint";
import ShotFade from "@/components/ui/ShotFade";
import SpeechBubble from "@/components/ui/SpeechBubble";
import TopBar from "@/components/ui/TopBar";
import { usePointer } from "@/hooks/usePointer";
import { useScrollProgress } from "@/hooks/useScrollProgress";
import { experience } from "@/data/experience";
import { cine } from "@/lib/config/cinematics";
import { scrollRuntime } from "@/lib/timeline";
import { useStore } from "@/lib/store";

const Experience = dynamic(() => import("@/components/canvas/Experience"), { ssr: false });
const Scene3D = dynamic(() => import("@/components/three/Scene3D"), { ssr: false });
const DebugPanel = dynamic(() => import("@/components/ui/DebugPanel"), { ssr: false });

/** Client shell: environment detection, the pinned stage with the HTML overlays, and the canvas. */
export default function PortfolioApp({ onSection3 }: { onSection3?: () => void }) {
  const stage = useRef<HTMLElement>(null);
  const [envReady, setEnvReady] = useState(false);
  // 3D is the default; ?mode=2d keeps the original painted version.
  const [mode, setMode] = useState<"3d" | "2d">("3d");
  const debug = useStore((st) => st.debug);
  const inHero = useStore((st) => st.phase === "ready" && st.progress < 0.02);
  const { needsGyroPermission, enableGyro } = usePointer();

  useEffect(() => {
    const detect = () => {
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      const m = new URLSearchParams(window.location.search).get("mode") === "2d" ? "2d" : "3d";
      setMode(m);
      // CSS hook: overlays switch to white, shadowed text over the 3D scene.
      document.documentElement.dataset.mode = m;
      useStore.getState().setEnv({
        isMobile: coarse && window.innerWidth < cine.performance.mobileMaxWidth,
        reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        debug: new URLSearchParams(window.location.search).get("debug") === "1",
        aspect: window.innerWidth / window.innerHeight,
      });
      setEnvReady(true);
    };
    const t = window.setTimeout(detect, 0);
    return () => window.clearTimeout(t);
  }, []);

  // Section 3 hook: the master timeline's "section3" label / onComplete.
  useEffect(() => {
    if (!onSection3) return;
    scrollRuntime.onSection3.push(onSection3);
    return () => {
      scrollRuntime.onSection3 = scrollRuntime.onSection3.filter((f) => f !== onSection3);
    };
  }, [onSection3]);

  useScrollProgress(stage, experience.length, envReady);

  return (
    <>
      {envReady && (mode === "3d" ? <Scene3D /> : <Experience />)}
      {/* Wrapper keeps GSAP's pin-spacer out of React's sibling list. */}
      <div className="relative z-10">
        <main ref={stage} className="stage relative h-[100svh] w-full overflow-hidden">
          <HeroText />
          {/* In 3D the list is drawn on glass panels; the HTML stays for screen readers. */}
          <div className={mode === "3d" ? "sr-only" : undefined}>
            <ExperienceTimeline />
          </div>
        </main>
      </div>
      <SpeechBubble />
      <TopBar />
      <ScrollHint />
      <ShotFade />
      <Cursor />
      {needsGyroPermission && inHero && (
        <button type="button" onClick={enableGyro} className="label fixed bottom-20 left-6 z-40 rounded-full border border-[var(--ink)] bg-[var(--paper)]/80 px-3 py-1.5">
          Tilt to look around
        </button>
      )}
      <ReadyGate />
      {debug && <DebugPanel />}
    </>
  );
}
