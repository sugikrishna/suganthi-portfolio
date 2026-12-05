/**
 * Every tunable number of the cinematic lives here.
 * Units: metres, degrees, seconds unless stated. Colours are hex strings.
 * In ?debug=1 the leva panel edits a live copy (`cine`) and "Copy JSON" prints
 * a replacement for `defaultCinematics` below.
 */

import { defaultScene3d } from "@/lib/config/scene3d";

export type Vec3 = [number, number, number];

export const defaultCinematics = {
  scroll: {
    lenis: { lerp: 0.08, wheelMultiplier: 0.9, touchMultiplier: 1.4, smoothWheel: true },
    scrub: 1.2,
    lengthsVh: { hero: 120, walk: 220, doorway: 80, settle: 100, experienceItem: 90, cloud: 120 },
    snap: { durationMin: 0.6, durationMax: 1.2, delay: 0.15, ease: "power2.inOut", radiusVh: 40 },
    damp: { position: 0.25, lookAt: 0.3, fov: 0.4 },
    velocity: {
      clamp: 1,
      damp: 0.5,
      pxPerFrameAtOne: 45,
      fovKickDeg: 2,
      leafFallMultiplier: 1.5,
      ringSpinBoost: 0.4,
      chromaticMax: 0.0008,
      restSeconds: 0.6,
    },
    idleAfterMs: 300,
  },

  /** Where things happen inside each scroll segment (0..1 of that segment). */
  phases: {
    heroTextOut: [0.45, 0.95] as [number, number],
    heroHintOut: [0.0, 0.25] as [number, number],
    bubbleHideHero: 0.08,
    ringFadeWalk: [0.05, 0.4] as [number, number],
    turnFraction: 0.2,
    walkSideEnd: 0.55,
    stopTurnEnd: 0.85,
    establishArrive: 0.5,
    experienceFrameArrive: 0.45,
    officeLabel: 0.85,
    itemReveal: 0.2,
    itemSnap: 0.5,
    officeReveal: [3.4, 2.2] as [number, number],
    keyLightRamp: [0.6, 1.0] as [number, number],
    panelIn: [0.85, 1.0] as [number, number],
    panelOut: [0.0, 0.25] as [number, number],
    cloudFill: [0.15, 0.85] as [number, number],
  },

  camera: {
    fov: 35,
    near: 0.1,
    far: 200,
    k0: { pos: [0, 1.6, 8.0] as Vec3, look: [0, 1.5, 0] as Vec3, fov: 35 },
    k1: { pos: [0.6, 1.55, 6.2] as Vec3, look: [0, 1.55, 0] as Vec3, fov: 33 },
    k2: { offset: [0.9, 1.65, 2.6] as Vec3, lookOffset: [0, 1.4, -3] as Vec3, fov: 35, knotSpacing: 1.6 },
    k3: { fovPeak: 42, fovEnd: 36, tiltDeg: 4, breathingDeg: 0.35, breathingHz: 0.45 },
    k4: { pos: [-2.5, 2.2, 5.0] as Vec3, look: [0, 1.3, 0] as Vec3, fov: 35, panDeg: 8 },
    k5: { pos: [1.8, 1.6, 4.2] as Vec3, look: [0.4, 1.4, 0] as Vec3, fov: 32, driftCloser: 0.4 },
    k6: { dolly: 6, fovStart: 36, fovEnd: 45 },
    introSeconds: 2.6,
    curveAlpha: 0.5,
    walkBob: { amplitude: 0.015, rollDeg: 0.3 },
    handheld: { frequency: 0.15, position: 0.01, rotationDeg: 0.15 },
    maxRollDeg: 0.5,
    dof: { bokehOutdoor: 2, bokehIndoor: 3, focusDamp: 0.3, windowPullSeconds: 0.8, focusRange: 2.5 },
    responsive: { referenceAspect: 1.7778, portraitPullBack: 0.25, portraitLift: 0.17, damp: 0.5 },
  },

  pointer: {
    dampCamera: 0.35,
    dampLayers: 0.2,
    cameraX: 0.25,
    cameraY: 0.12,
    yawDeg: 1.5,
    pitchDeg: 0.8,
    layerAmplitude: 0.025,
    layerFactors: { foreground: 1.0, avatar: 0.6, mid: 0.35, far: 0.15, sky: 0.05 },
    fastScrollThreshold: 0.5,
    fastScrollInfluence: 0.5,
    restoreSeconds: 0.5,
    lookDeadZone: 0.2,
    rimShift: 0.05,
    cursor: { dot: 8, ring: 34, ringHover: 64, lerp: 0.15 },
    magnetic: { pull: 0.3, radius: 80, elasticAmplitude: 1, elasticPeriod: 0.4, returnSeconds: 0.9 },
    letters: { radius: 140, rise: 6, tiltDeg: 4, damp: 0.12 },
    gyro: { amplitude: 0.5, rangeDeg: 25 },
  },

  light: {
    sun: "#FFB36B",
    sunElevationDeg: 12,
    sunAzimuthDeg: 35,
    skyFill: "#9EC3E6",
    ambient: "#F4E6D0",
    rim: { color: "#FFC98A", widthPx: 2, intensity: 0.6 },
    lightWrapPx: 2,
    shadow: { opacity: 0.35, width: 0.42, lengthAtTenDeg: 1.6, occlusion: 0.45 },
    doorway: { exposureDip: 0.85, adaptSeconds: 0.8 },
    office: {
      key: "#FFD3A1",
      keyEnd: "#FFB070",
      ambient: "#EADBC4",
      shaftCount: 4,
      shaftOpacity: 0.18,
      shaftBreath: 0.04,
      shaftHz: 0.1,
      shaftRotateDeg: 6,
      dustCount: 300,
      dustSizeMin: 0.6,
      dustSizeMax: 1.6,
      dustShaftBoost: 2.2,
    },
    haze: { far: 0.35, mid: 0.12, near: 0 },
  },

  post: {
    toneMapping: "AGX" as "AGX" | "ACES",
    exposure: 1.15,
    bloomThreshold: 0.85,
    bloomIntensity: 0.4,
    bloomRadius: 0.6,
    vignette: 0.35,
    grain: 0.04,
    warmHighlights: 0.06,
    tealShadows: 0.035,
  },

  text: {
    dissolveSeconds: 1.4,
    chromeDelay: 0.6,
    chromeFadeSeconds: 0.6,
    nameStagger: 0.035,
    nameDuration: 1.2,
    nameDelay: 0.3,
    nameBlurPx: 12,
    nameRisePct: 40,
    roleCharMs: 28,
    bubbleDrawSeconds: 0.5,
    bubbleBackOut: 2,
    bubbleScaleFrom: 0.8,
    itemRisePx: 24,
    itemDuration: 0.7,
    itemDimOpacity: 0.35,
  },

  avatar: {
    heightMeters: 1.75,
    crossfadeFrames: 6,
    waveBubbleFraction: 0.33,
    headBubbleOffset: [0.55, 1.75, 0] as Vec3,
  },

  /** World layout (metres). Office-relative values are offsets from officeOrigin. */
  world: {
    avatarStart: [0.5, 0, 0] as Vec3,
    door: [4.0, 0, -10] as Vec3,
    insideDoor: [4.0, 0, -12.6] as Vec3,
    officeOrigin: [1.4, 0, -17] as Vec3,
    officeStand: [-0.6, 0, 0.2] as Vec3,
    facadeZ: -10,
    doorWidth: 1.7,
    doorHeight: 2.7,
    windowWallZ: -5,
  },

  preloader: {
    placeholderSeconds: 4.2,
    cellPx: 11,
    charset: " .:-=+*#%@",
    ink: "#27427A",
    background: "#EFE9DC",
  },

  leaves: { count: 110, mobileCount: 36, nearFraction: 0.18, fallSpeed: 0.32, flutter: 2.4, size: 0.11, drift: 0.5 },
  ring: { count: 16, radius: 3.8, rows: [3.05, 0.12] as [number, number], cardSize: [0.62, 0.42] as [number, number], spinPerVh: 0.004, idleSpin: 0.03, center: [0.6, 0, -0.6] as Vec3 },
  clouds: { drift: 0.01, bankSpeed: 1 },
  painted: { idleDrift: 0.02, swayFrequency: 0.9 },
  scene3d: defaultScene3d,
  performance: { mobileMaxWidth: 820, dprDesktop: [1, 2] as [number, number], dprMobile: [1, 1.5] as [number, number], atlasCellDesktop: 640, atlasCellMobile: 384 },
};

export type Cinematics = typeof defaultCinematics;

function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/** Live, mutable copy that every runtime system reads each frame. */
export const cine: Cinematics = deepClone(defaultCinematics);

type Json = string | number | boolean | Json[] | { [k: string]: Json };

export function setCineValue(path: string[], value: Json): void {
  let node: Record<string, unknown> = cine as unknown as Record<string, unknown>;
  for (let i = 0; i < path.length - 1; i++) {
    node = node[path[i]] as Record<string, unknown>;
  }
  node[path[path.length - 1]] = value;
}

export function applyCinematics(next: Cinematics): void {
  Object.assign(cine, deepClone(next));
}

/** Produces the source of cinematics.ts' default object, for pasting back. */
export function serializeCinematics(): string {
  return `export const defaultCinematics = ${JSON.stringify(cine, null, 2)};\n`;
}
