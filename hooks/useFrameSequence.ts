"use client";

import { useRef } from "react";
import { cine } from "@/lib/config/cinematics";
import type { AvatarPose, ClipName } from "@/lib/director";
import type { AvatarLibrary } from "@/lib/avatarLibrary";
import { clamp, mod, smoothstep } from "@/lib/math";

export interface FrameSel {
  clip: ClipName;
  frame: number;
  flip: boolean;
}

export interface FrameBlend {
  a: FrameSel;
  b: FrameSel;
  mix: number;
}

/**
 * Turns the director's pose (scroll-mapped) plus time (wave / idle) and the pointer (look poses)
 * into two frames and a crossfade weight. Scroll-mapped frames are pure functions of scroll,
 * so scrolling backwards plays every clip in reverse.
 */
export function useFrameSequence(lib: AvatarLibrary) {
  const waveStart = useRef<number | null>(null);

  const intFrame = (clip: ClipName, f: number): number => {
    const n = lib.meta[clip].frameCount;
    return lib.meta[clip].loop ? mod(Math.floor(f), n) : clamp(Math.round(f), 0, n - 1);
  };

  const idleAt = (seconds: number): FrameSel => {
    const m = lib.meta.idle_loop;
    return { clip: "idle_loop", frame: mod(Math.floor(seconds * m.fps), m.frameCount), flip: false };
  };

  /** Hero, time-based: wave once when the hero is revealed, crossfade into idle_loop. */
  const heroTime = (nowS: number, ready: boolean): FrameBlend => {
    const w = lib.meta.wave_front;
    const still: FrameSel = { clip: "wave_front", frame: 0, flip: false };
    if (!ready || waveStart.current === null) return { a: still, b: still, mix: 0 };
    const t = nowS - waveStart.current;
    const dur = w.frameCount / w.fps;
    const xf = cine.avatar.crossfadeFrames / w.fps;
    if (t < dur) {
      const a: FrameSel = { clip: "wave_front", frame: clamp(Math.floor(t * w.fps), 0, w.frameCount - 1), flip: false };
      const k = smoothstep(dur - xf, dur, t);
      return { a, b: idleAt(Math.max(0, t - (dur - xf))), mix: k };
    }
    const idle = idleAt(t - dur + xf);
    return { a: idle, b: idle, mix: 0 };
  };

  const withLook = (base: FrameBlend, pointerX: number): FrameBlend => {
    const dz = cine.pointer.lookDeadZone;
    const w = clamp((Math.abs(pointerX) - dz) / (1 - dz));
    if (w <= 0 || base.mix > 0) return base;
    const clip: ClipName = pointerX < 0 ? "look_left" : "look_right";
    const n = lib.meta[clip].frameCount;
    return { a: base.a, b: { clip, frame: clamp(Math.round(w * (n - 1)), 0, n - 1), flip: false }, mix: smoothstep(0, 0.25, w) };
  };

  return {
    /** Mark the moment the hero is revealed (the wave plays once from here). */
    startWave: (nowS: number, skip: boolean) => {
      if (waveStart.current !== null) return;
      const w = lib.meta.wave_front;
      waveStart.current = skip ? nowS - w.frameCount / w.fps - 1 : nowS;
    },
    waveStartedAt: () => waveStart.current,
    resolve: (pose: AvatarPose, nowS: number, ready: boolean, pointerX: number, idleClockS: number): FrameBlend => {
      if (pose.timeMode === "hero") return withLook(heroTime(nowS, ready), pointerX);
      if (pose.timeMode === "idle") {
        const idle = idleAt(idleClockS);
        return withLook({ a: idle, b: idle, mix: 0 }, pointerX);
      }
      const a: FrameSel = { clip: pose.clip, frame: intFrame(pose.clip, pose.frame), flip: pose.flipX };
      if (pose.next) {
        return { a, b: { clip: pose.next.clip, frame: intFrame(pose.next.clip, pose.next.frame), flip: pose.next.flipX }, mix: pose.next.weight };
      }
      if (pose.fromTimeWeight > 0) return { a, b: heroTime(nowS, ready).a, mix: pose.fromTimeWeight };
      if (pose.toTimeWeight > 0) return { a, b: idleAt(idleClockS), mix: pose.toTimeWeight };
      return { a, b: a, mix: 0 };
    },
  };
}
