"use client";

import gsap from "gsap";
import { useEffect, useRef } from "react";

/** Runs a callback on gsap.ticker (same clock as Lenis) without re-rendering React. */
export function useTicker(cb: (time: number, dt: number) => void): void {
  const ref = useRef(cb);
  useEffect(() => {
    ref.current = cb;
  });
  useEffect(() => {
    const fn = (time: number, deltaMs: number) => ref.current(time, deltaMs / 1000);
    gsap.ticker.add(fn);
    return () => gsap.ticker.remove(fn);
  }, []);
}
