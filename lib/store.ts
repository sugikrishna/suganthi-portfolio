"use client";

import { create } from "zustand";

export type Phase = "loading" | "dissolving" | "ready";

export interface AvatarDebugInfo {
  clip: string;
  frame: number;
  frameCount: number;
  blendClip: string;
  blend: number;
  contacts: number[];
  anchor: [number, number];
  source: "real" | "placeholder";
}

interface LoadTask {
  weight: number;
  done: number;
}

export interface AppState {
  /** Master timeline position in vh units (0..totalVh), already scrub-smoothed. */
  s: number;
  totalVh: number;
  progress: number;
  /** Normalised scroll velocity (-1..1), un-damped. */
  velocity: number;
  lastScrollAt: number;
  pointer: { x: number; y: number };
  pointerIsTouch: boolean;
  phase: Phase;
  dissolveStartedAt: number;
  readyAt: number;
  tasks: Record<string, LoadTask>;
  externalProgress: number;
  isMobile: boolean;
  reducedMotion: boolean;
  debug: boolean;
  aspect: number;
  activeItem: number;
  cursorLabel: string;
  cursorHover: boolean;
  avatarDebug: AvatarDebugInfo | null;
  section3Reached: boolean;
  bubble: boolean;
  configVersion: number;
  setS: (s: number, progress: number) => void;
  setTotal: (totalVh: number) => void;
  setVelocity: (v: number) => void;
  setPointer: (x: number, y: number, touch: boolean) => void;
  setPhase: (p: Phase) => void;
  addTask: (id: string, weight?: number) => void;
  progressTask: (id: string, done: number) => void;
  setExternalProgress: (p: number) => void;
  setEnv: (env: Partial<Pick<AppState, "isMobile" | "reducedMotion" | "debug" | "aspect">>) => void;
  setActiveItem: (i: number) => void;
  setCursor: (hover: boolean, label: string) => void;
  setAvatarDebug: (d: AvatarDebugInfo) => void;
  setSection3: (v: boolean) => void;
  setBubble: (v: boolean) => void;
  bumpConfig: () => void;
}

export const useStore = create<AppState>((set) => ({
  s: 0,
  totalVh: 1,
  progress: 0,
  velocity: 0,
  lastScrollAt: 0,
  pointer: { x: 0, y: 0 },
  pointerIsTouch: false,
  phase: "loading",
  dissolveStartedAt: 0,
  readyAt: 0,
  tasks: {},
  externalProgress: 1,
  isMobile: false,
  reducedMotion: false,
  debug: false,
  aspect: 16 / 9,
  activeItem: -1,
  cursorLabel: "",
  cursorHover: false,
  avatarDebug: null,
  section3Reached: false,
  bubble: false,
  configVersion: 0,
  setS: (s, progress) => set({ s, progress }),
  setTotal: (totalVh) => set({ totalVh }),
  setVelocity: (velocity) => set({ velocity, lastScrollAt: performance.now() }),
  setPointer: (x, y, touch) => set({ pointer: { x, y }, pointerIsTouch: touch }),
  setPhase: (phase) =>
    set((st) => ({
      phase,
      dissolveStartedAt: phase === "dissolving" ? performance.now() : st.dissolveStartedAt,
      readyAt: phase === "ready" ? performance.now() : st.readyAt,
    })),
  addTask: (id, weight = 1) =>
    set((st) => (st.tasks[id] ? st : { tasks: { ...st.tasks, [id]: { weight, done: 0 } } })),
  progressTask: (id, done) =>
    set((st) => {
      const t = st.tasks[id];
      if (!t) return st;
      return { tasks: { ...st.tasks, [id]: { ...t, done: Math.max(t.done, Math.min(1, done)) } } };
    }),
  setExternalProgress: (externalProgress) => set({ externalProgress }),
  setEnv: (env) => set(env),
  setActiveItem: (activeItem) => set({ activeItem }),
  setCursor: (cursorHover, cursorLabel) => set({ cursorHover, cursorLabel }),
  setAvatarDebug: (avatarDebug) => set({ avatarDebug }),
  setSection3: (section3Reached) => set({ section3Reached }),
  setBubble: (bubble) => set({ bubble }),
  bumpConfig: () => set((st) => ({ configVersion: st.configVersion + 1 })),
}));

/** Weighted loading progress 0..1 across our own tasks and drei's loading manager. */
export function selectLoadProgress(st: AppState): number {
  const tasks = Object.values(st.tasks);
  const total = tasks.reduce((a, t) => a + t.weight, 0) + 1;
  const done = tasks.reduce((a, t) => a + t.weight * t.done, 0) + st.externalProgress;
  return tasks.length === 0 ? 0 : done / total;
}

if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (window as unknown as { __portfolioStore?: typeof useStore }).__portfolioStore = useStore;
}
