import * as THREE from "three";
import { createPose, createShot, type CharacterPose, type Shot, type Story } from "@/lib/three/story";

/** Per-frame state of the 3D scene, written by <StoryDirector3D/> and <Character/>. */
export const state3d: {
  story: Story | null;
  pose: CharacterPose;
  shot: Shot;
  /** Seconds of intro played (fast-forwarded when the visitor scrolls early). */
  introT: number;
  waveSeconds: number;
  /** Continuous active experience item (−1 before the first). */
  activeF: number;
  /** Character's head in world space and current gait phase (0..1). */
  head: THREE.Vector3;
  gaitPhase: number;
  walking: number;
  aspect: number;
  /** World position of the panel being read (DOF focus during the experience section). */
  panelFocus: THREE.Vector3;
  panelFocusAmount: number;
  rigSource: "glb" | "stand-in" | "loading";
} = {
  story: null,
  pose: createPose(),
  shot: createShot(),
  introT: 0,
  waveSeconds: 2.6,
  activeF: -1,
  head: new THREE.Vector3(1.6, 1.6, -3.2),
  gaitPhase: 0,
  walking: 0,
  aspect: 16 / 9,
  panelFocus: new THREE.Vector3(6.45, 1.8, -12.45),
  panelFocusAmount: 0,
  rigSource: "loading",
};
