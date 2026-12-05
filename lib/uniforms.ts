import * as THREE from "three";
import { cine } from "@/lib/config/cinematics";

/** One shared "time of day" uniform set. Materials reference these objects directly. */
export const shared = {
  uTime: { value: 0 },
  uSunColor: { value: new THREE.Color(cine.light.sun) },
  uSkyColor: { value: new THREE.Color(cine.light.skyFill) },
  uAmbient: { value: new THREE.Color(cine.light.ambient) },
  uKeyColor: { value: new THREE.Color(cine.light.office.key) },
  uKeyLight: { value: 0 },
  /** Screen-space direction towards the sun (for rims and light wrap). */
  uRimDir: { value: new THREE.Vector2(0.6, 0.8) },
  uSunDir: { value: new THREE.Vector3(0.5, 0.2, -0.8) },
  uPointerLayer: { value: new THREE.Vector2() },
  uIndoor: { value: 0 },
  uOfficeReveal: { value: 0 },
  uGrain: { value: cine.post.grain },
};

export type SharedUniforms = typeof shared;
