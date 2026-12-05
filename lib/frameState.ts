import * as THREE from "three";
import type { AvatarPose, CameraShot, Director, LightState } from "@/lib/director";

/** Per-frame derived state, written once by <SceneDirector/> and read by every canvas component. */
export const frameState: {
  director: Director | null;
  s: number;
  velocity: number;
  pose: AvatarPose | null;
  shot: CameraShot;
  light: LightState;
  pointerCam: THREE.Vector2;
  pointerLayer: THREE.Vector2;
  pointerInfluence: number;
  exposure: number;
  bokeh: number;
  focus: THREE.Vector3;
  avatarHead: THREE.Vector3;
  cameraInside: boolean;
  intro: number;
  reduced: boolean;
  bubbleScreen: THREE.Vector2;
} = {
  director: null,
  s: 0,
  velocity: 0,
  pose: null,
  shot: { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 35, tiltDeg: 0, indoor: 0 },
  light: { sunAmount: 1, keyLight: 0, experienceT: 0, cloud: 0, panel: 0, heroText: 1, hint: 1, ring: 1, bubbleAllowed: true },
  pointerCam: new THREE.Vector2(),
  pointerLayer: new THREE.Vector2(),
  pointerInfluence: 1,
  exposure: 1,
  bokeh: 2,
  focus: new THREE.Vector3(),
  avatarHead: new THREE.Vector3(),
  cameraInside: false,
  intro: 0,
  reduced: false,
  bubbleScreen: new THREE.Vector2(-999, -999),
};
