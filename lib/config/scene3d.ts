/**
 * Every tunable number of the 3D version. Units: metres, degrees, seconds; colours are hex.
 * World axes: +y up; the street runs along z (camera looks toward -z at the hero), the studio
 * façade is the plane x = facadeX facing -x, the office is behind it (x > facadeX).
 * Merged into `cinematics.ts` as `scene3d`, so ?debug=1 edits it live and Copy JSON includes it.
 */

type V3 = [number, number, number];
type V2 = [number, number];

export const defaultScene3d = {
  world: {
    facadeX: 4.6,
    facadeThickness: 0.3,
    facadeHeight: 7.6,
    facadeFrom: -17.5,
    facadeTo: -2.0,
    doorZ: -9.6,
    doorWidth: 1.6,
    doorHeight: 2.6,
    roadFrom: -9,
    kerbX: 0.2,
    officeBackX: 12.6,
    officeFromZ: -16.5,
    officeToZ: -3.5,
    officeHeight: 3.6,
    windowSill: 0.55,
    windowTop: 3.0,
    /** Façade windows (z from, z to) on either side of the door. They light the office. */
    windows: [
      [-15.6, -11.4],
      [-7.8, -4.6],
    ] as V2[],
    treeZ: [3, -4, -11.5, -19, -27, -35, -44, -53] as number[],
    treeX: 0.55,
  },

  character: {
    heightMeters: 1.7,
    /** Intro walk speed toward the camera. */
    walkSpeed: 1.15,
    /** Distance covered by one full gait cycle (two steps) of the Walk clip: tune until the feet stick. */
    walkCycleMeters: 1.4,
    standInCycleMeters: 1.3,
    /** Every animation change crossfades over this (0.3–0.5 s). */
    fadeSeconds: 0.4,
    turnRateDeg: 240,
    /** Below this speed (m/s) a scroll-driven walk settles into idle. */
    idleBelowSpeed: 0.1,
    idleHoldSeconds: 0.25,
    /** How far back the Stand-to-Sit clip moves the hips (stand-in only; a .glb clip has its own). */
    sitBackMeters: 0.35,
    /** Where the desk chair waits (pulled out) until the character sits: x, z, yaw degrees. */
    chairOut: [8.15, -11.55, 35] as V3,
    seatHeight: 0.48,
    /** Rotate an imported .glb if it does not face +z. */
    glbYawOffsetDeg: 0,
    blinkEvery: [2.4, 5.4] as V2,
    blinkSeconds: 0.16,
    eyeYawDeg: 24,
    eyePitchDeg: 14,
    headShare: 0.35,
    lookDamp: 0.12,
    /** Fraction of the wave when the "Hi" bubble pops. */
    bubbleAt: 0.38,
    bubbleOffset: [0.42, 0.3, 0] as V3,
  },

  intro: {
    start: [1.35, 0, -7.6] as V3,
    hero: [1.6, 0, -3.2] as V3,
    idleBeforeWalk: 0.7,
    stopPause: 0.35,
    /** Stand-in wave length; a .glb "Wave" clip uses its own duration. */
    waveSeconds: 2.6,
    glideSeconds: 5.4,
    fadeInSeconds: 1.6,
    /** Intro runs this much faster if the visitor scrolls before it ends. */
    skipSpeed: 3.5,
  },

  /** Scroll story. Fractions are of the segments in cinematics.scroll.lengthsVh, so every moment keeps its 2D scroll position. */
  story: {
    waypoints: [
      [1.6, 0, -3.2],
      [2.35, 0, -6.6],
      [4.0, 0, -9.6],
      [5.6, 0, -9.6],
      [6.5, 0, -10.95],
      [7.4, 0, -12.2],
    ] as V3[],
    turnStart: 0.0,
    walkStart: 0.07,
    walkEase: 0.1,
    /** Fraction of "settle" at which the character reaches the desk. */
    arrive: 0.5,
    faceDeskEnd: 0.6,
    sitStart: 0.62,
    sitEnd: 0.98,
    deskYawDeg: 180,
  },

  camera: {
    fov: 38,
    near: 0.05,
    far: 420,
    introStart: { pos: [0.3, 2.7, 8.8] as V3, look: [1.5, 1.35, -6.5] as V3, fov: 42 },
    hero: { pos: [2.55, 1.4, 0.95] as V3, look: [0.72, 1.18, -3.4] as V3, fov: 36 },
    heroEnd: { pos: [2.35, 1.46, 0.15] as V3, look: [0.86, 1.2, -3.5] as V3, fov: 35 },
    /** How much the intro look target tracks the walking character. */
    introTrack: 0.65,
    follow: { back: 2.8, height: 1.62, lookAhead: 2.4, lookHeight: 1.25, side: 0.4, fov: 44 },
    /** walk fractions over which the camera hands over from the hero shot to the follow cam. */
    followIn: [0.0, 0.3] as V2,
    /** settle fractions over which it hands over from the follow cam to the desk shot. */
    deskIn: [0.3, 0.95] as V2,
    desk: { center: [7.4, 1.3, -12.45] as V3, radius: 3.5, height: 0.4, angleStartDeg: 16, angleEndDeg: -20, fov: 40, lookToPanel: 0.28 },
    exit: { rise: 2.6, pullBack: 1.4, fov: 48 },
    damp: { position: 0.3, look: 0.25, fov: 0.45 },
    handheld: { position: 0, rotationDeg: 0, frequency: 0.32 },
    pointer: { moveX: 0.03, moveY: 0.015 },
    walkBob: 0,
    portrait: { pullBack: 0.35, lift: 0.15 },
  },

  light: {
    sunDir: [-0.44, 0.79, -0.43] as V3,
    sunColor: "#FFD2A0",
    sunIntensity: 3.4,
    hemiSky: "#CFE2F1",
    hemiGround: "#B98C66",
    hemiIntensity: 0.18,
    envIntensityOutdoor: 0.6,
    envIntensityIndoor: 0.45,
    indoorColor: "#F2B45B",
    indoorIntensity: 1.6,
    lampIntensity: 2.2,
    shadowMapDesktop: 2048,
    shadowMapMobile: 1024,
    shadowExtent: 10,
    shadowRadius: 3,
    shadowBias: -0.0004,
    shadowNormalBias: 0.03,
    fogColor: "#DCE6EE",
    fogNear: 45,
    fogFar: 260,
    exposureOutdoor: 0.95,
    exposureIndoor: 1.15,
    doorwayDip: 0.82,
    adaptSeconds: 0.9,
  },

  shafts: { intensity: 0.3, length: 7.5, color: "#FFE0AE" },
  dust: { count: 460, mobileCount: 160, size: 0.02, brightness: 1.2 },
  leaves: { count: 70, mobileCount: 26, area: [10, 7, 24] as V3, fallSpeed: 0.45, size: 0.09 },

  post: { aoRadius: 0.9, aoIntensity: 2.6, focusRange: 4, bokehScale: 1.1, bloomThreshold: 0.92, bloomIntensity: 0.3, vignette: 0.12 },

  panels: {
    size: [1.3, 0.9] as V2,
    planeX: 6.45,
    centerZ: -12.45,
    columnOffset: 1.5,
    top: 2.0,
    rowGap: 1.02,
    headerY: 2.72,
    activePush: 0.25,
    dimOpacity: 0.8,
    float: 0.025,
    /** Panels fade in over this part of "settle". */
    appear: [0.55, 0.95] as V2,
    textureWidth: 1024,
  },

  performance: { dprDesktop: [1, 2] as V2, dprMobile: [1, 1.4] as V2 },
};

export type Scene3d = typeof defaultScene3d;
