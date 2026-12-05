"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { cine } from "@/lib/config/cinematics";
import { getSegments, restPoints, type Segments } from "@/lib/director";
import { clamp } from "@/lib/math";

gsap.registerPlugin(ScrollTrigger);

// Our own restore (sessionStorage) replaces the browser's, so the exact shot comes back after reload.
if (typeof window !== "undefined" && "scrollRestoration" in history) history.scrollRestoration = "manual";

/** Shared, non-reactive handles that per-frame code reads directly. */
export const scrollRuntime: {
  lenis: Lenis | null;
  timeline: gsap.core.Timeline | null;
  trigger: ScrollTrigger | null;
  seg: Segments | null;
  teleport: boolean;
  suppressSnap: boolean;
  onSection3: Array<() => void>;
} = { lenis: null, timeline: null, trigger: null, seg: null, teleport: true, suppressSnap: false, onSection3: [] };

const STORAGE_KEY = "portfolio-scroll";

export interface MasterOptions {
  stage: HTMLElement;
  items: number;
  debug: boolean;
  onUpdate: (s: number, progress: number) => void;
  onSection3: (reached: boolean) => void;
}

/** Converts vh units of the master timeline to px of document scroll. */
export const vhToPx = (vh: number): number => (vh * window.innerHeight) / 100;

/**
 * One master GSAP timeline (labels: hero, walk, office, experience, exp-N, section3)
 * scrubbed by a single pinned ScrollTrigger and driven by Lenis on gsap.ticker.
 */
export function createMasterTimeline(opts: MasterOptions): () => void {
  const seg = getSegments(opts.items);
  scrollRuntime.seg = seg;

  const L = cine.scroll.lenis;
  const lenis = new Lenis({
    lerp: L.lerp,
    wheelMultiplier: L.wheelMultiplier,
    touchMultiplier: L.touchMultiplier,
    smoothWheel: L.smoothWheel,
  });
  scrollRuntime.lenis = lenis;
  lenis.on("scroll", ScrollTrigger.update);
  const tick = (time: number) => lenis.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  const proxy = { s: 0 };
  const rest = restPoints(seg);
  const restProgress = rest.map((r) => r.s / seg.total);
  const radius = cine.scroll.snap.radiusVh / seg.total;

  const tl = gsap.timeline({
    defaults: { ease: "none" },
    onUpdate: () => opts.onUpdate(proxy.s, proxy.s / seg.total),
    onComplete: () => {
      opts.onSection3(true);
      scrollRuntime.onSection3.forEach((fn) => fn());
    },
    onReverseComplete: () => opts.onUpdate(0, 0),
    scrollTrigger: {
      trigger: opts.stage,
      start: "top top",
      end: () => `+=${vhToPx(seg.total)}`,
      pin: true,
      scrub: cine.scroll.scrub,
      invalidateOnRefresh: true,
      markers: opts.debug,
      onLeaveBack: () => opts.onSection3(false),
      onUpdate: (self) => {
        if (self.progress < 0.999) opts.onSection3(false);
        sessionStorage.setItem(STORAGE_KEY, String(Math.round(self.scroll())));
      },
    },
  });
  tl.to(proxy, { s: seg.total, duration: seg.total }, 0);
  tl.addLabel("hero", seg.hero.start);
  tl.addLabel("walk", seg.walk.start);
  for (const r of rest) if (r.name !== "hero") tl.addLabel(r.name, r.s);
  tl.addLabel("experience", seg.experience.start);
  tl.addLabel("section3", seg.total);
  scrollRuntime.timeline = tl;
  scrollRuntime.trigger = tl.scrollTrigger ?? null;

  // Rest-point snapping driven by Lenis (ScrollTrigger's own snap extrapolates velocity, which
  // throws instant jumps to the ends). Only snaps once scrolling has settled near a rest point.
  const S = cine.scroll.snap;
  const snapEase = gsap.parseEase(S.ease);
  let snapTimer = 0;
  const trySnap = () => {
    const st = tl.scrollTrigger;
    if (!st || scrollRuntime.suppressSnap || lenis.isStopped) return;
    const span = Math.max(1, st.end - st.start);
    const value = (lenis.animatedScroll - st.start) / span;
    if (value <= 0 || value >= 1) return;
    let best = -1;
    let bestD = radius;
    for (const p of restProgress) {
      const d = Math.abs(p - value);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best < 0 || bestD * span < 2) return;
    const duration = S.durationMin + (S.durationMax - S.durationMin) * clamp(bestD / radius);
    lenis.scrollTo(st.start + best * span, { duration, easing: (t: number) => snapEase(t) });
  };
  const onLenisScroll = () => {
    window.clearTimeout(snapTimer);
    if (scrollRuntime.suppressSnap || (lenis.isScrolling === "smooth" && Math.abs(lenis.targetScroll - lenis.animatedScroll) > 1)) return;
    snapTimer = window.setTimeout(trySnap, S.delay * 1000 + 120);
  };
  lenis.on("scroll", onLenisScroll);

  // Restore the exact shot after reload: jump scroll, then force the timeline there without scrub.
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  const saved = Number(sessionStorage.getItem(STORAGE_KEY) ?? "0");
  ScrollTrigger.refresh();
  if (saved > 0) {
    lenis.scrollTo(saved, { immediate: true, force: true });
    ScrollTrigger.update();
    const st = tl.scrollTrigger;
    if (st) {
      const p = clamp((saved - st.start) / Math.max(1, st.end - st.start));
      st.getTween()?.progress(1);
      tl.progress(p);
    }
  }
  opts.onUpdate(proxy.s, proxy.s / seg.total);
  scrollRuntime.teleport = true;

  return () => {
    window.clearTimeout(snapTimer);
    gsap.ticker.remove(tick);
    tl.scrollTrigger?.kill();
    tl.kill();
    lenis.destroy();
    scrollRuntime.lenis = null;
    scrollRuntime.timeline = null;
    scrollRuntime.trigger = null;
  };
}

/** Jump to a progress 0..1 (debug scrubber). */
export function jumpToProgress(p: number): void {
  const st = scrollRuntime.trigger;
  const lenis = scrollRuntime.lenis;
  if (!st || !lenis) return;
  scrollRuntime.suppressSnap = true;
  lenis.scrollTo(st.start + (st.end - st.start) * clamp(p), { immediate: true, force: true });
  ScrollTrigger.update();
  st.getTween()?.progress(1);
  scrollRuntime.teleport = true;
  window.setTimeout(() => (scrollRuntime.suppressSnap = false), 400);
}

/** Scroll to a timeline label. */
export function scrollToLabel(label: string): void {
  const tl = scrollRuntime.timeline;
  const st = scrollRuntime.trigger;
  const lenis = scrollRuntime.lenis;
  if (!tl || !st || !lenis) return;
  const p = tl.labels[label] / tl.duration();
  lenis.scrollTo(st.start + (st.end - st.start) * p);
}

if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (window as unknown as { __portfolioJump?: typeof jumpToProgress; __scroll?: typeof scrollRuntime }).__portfolioJump = jumpToProgress;
  (window as unknown as { __scroll?: typeof scrollRuntime }).__scroll = scrollRuntime;
}

if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (window as unknown as { __jumpToProgress?: typeof jumpToProgress }).__jumpToProgress = jumpToProgress;
}
