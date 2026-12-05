"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { createMasterTimeline, scrollRuntime } from "@/lib/timeline";
import { getSegments } from "@/lib/director";
import { useStore } from "@/lib/store";

/**
 * Builds Lenis + the master ScrollTrigger timeline on the pinned stage and mirrors the
 * scrubbed timeline position into the store. Scroll is locked until the hero is revealed.
 */
export function useScrollProgress(stage: React.RefObject<HTMLElement | null>, items: number, enabled: boolean): void {
  const configVersion = useStore((st) => st.configVersion);
  const debug = useStore((st) => st.debug);
  const phase = useStore((st) => st.phase);
  const lastVersion = useRef(-1);

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el || !enabled) return;
    lastVersion.current = configVersion;
    const seg = getSegments(items);
    useStore.getState().setTotal(seg.total);
    const dispose = createMasterTimeline({
      stage: el,
      items,
      debug,
      onUpdate: (s, progress) => useStore.getState().setS(s, progress),
      onSection3: (reached) => {
        if (useStore.getState().section3Reached !== reached) useStore.getState().setSection3(reached);
      },
    });
    const lenis = scrollRuntime.lenis;
    if (lenis && useStore.getState().phase !== "ready") lenis.stop();
    const onScroll = () => useStore.getState().setVelocity(lenis ? lenis.velocity : 0);
    lenis?.on("scroll", onScroll);
    return () => {
      dispose();
    };
  }, [stage, items, enabled, debug, configVersion]);

  useEffect(() => {
    const lenis = scrollRuntime.lenis;
    if (!lenis) return;
    if (phase === "ready") lenis.start();
    else lenis.stop();
  }, [phase]);
}
