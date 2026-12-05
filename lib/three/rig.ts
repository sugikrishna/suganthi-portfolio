import * as THREE from "three";
import { smoothstep } from "@/lib/math";
import { CHAR_STATES, type CharState } from "@/lib/three/story";

export type Weights = Record<CharState, number>;

export interface RigInput {
  weights: Weights;
  /** 0..1 gait cycle (left heel strike at 0). */
  gaitPhase: number;
  /** Seconds into the wave, or −1. */
  waveT: number;
  /** 0..1 stand → sit progress. */
  sit: number;
  /** Clock in seconds. */
  time: number;
  /** Look direction in the character's local frame (radians), already damped and clamped. */
  lookYaw: number;
  lookPitch: number;
  blink: number;
  smile: number;
  /** Walking away from the camera (uses a "WalkAway" clip when the model has one). */
  away: boolean;
}

/** Common interface of the stand-in and an imported .glb character. Feet at the origin, facing +z. */
export interface Rig {
  readonly object: THREE.Object3D;
  readonly source: "glb" | "stand-in";
  readonly waveSeconds: number;
  readonly cycleMeters: number;
  headWorld(out: THREE.Vector3): THREE.Vector3;
  update(input: RigInput, dt: number): void;
  dispose(): void;
}

export function zeroWeights(): Weights {
  return { Idle: 0, Walk: 0, Wave: 0, Sit: 0, Type: 0 };
}

/**
 * Crossfades between animation states: the active state's raw weight rises linearly over
 * `fadeSeconds`, the others fall; the output is eased and normalised so poses never snap.
 */
export class StateBlender {
  private raw: Weights = zeroWeights();
  readonly out: Weights = zeroWeights();
  current: CharState = "Idle";

  constructor(initial: CharState = "Idle") {
    this.current = initial;
    this.raw[initial] = 1;
    this.out[initial] = 1;
  }

  update(target: CharState, dt: number, fadeSeconds: number): Weights {
    this.current = target;
    const step = fadeSeconds > 0 ? dt / fadeSeconds : 1;
    let sum = 0;
    for (const s of CHAR_STATES) {
      const goal = s === target ? 1 : 0;
      const r = this.raw[s];
      this.raw[s] = goal > r ? Math.min(goal, r + step) : Math.max(goal, r - step);
      const eased = smoothstep(0, 1, this.raw[s]);
      this.out[s] = eased;
      sum += eased;
    }
    if (sum <= 1e-5) {
      this.out[target] = 1;
      return this.out;
    }
    for (const s of CHAR_STATES) this.out[s] /= sum;
    return this.out;
  }

  snap(target: CharState): void {
    for (const s of CHAR_STATES) {
      this.raw[s] = s === target ? 1 : 0;
      this.out[s] = this.raw[s];
    }
    this.current = target;
  }
}
