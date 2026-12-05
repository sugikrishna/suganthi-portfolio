import * as THREE from "three";
import { cine } from "@/lib/config/cinematics";
import { getSegments, local, type Segments } from "@/lib/director";
import { clamp, invLerp, lerp, sineInOut, smoothstep } from "@/lib/math";

/** Animation states. A .glb provides clips with these names (see MODEL-SPEC.md). */
export type CharState = "Idle" | "Walk" | "Wave" | "Sit" | "Type";
export const CHAR_STATES: CharState[] = ["Idle", "Walk", "Wave", "Sit", "Type"];

export interface CharacterPose {
  position: THREE.Vector3;
  /** Target heading in radians; 0 faces +z (toward the hero camera). */
  yaw: number;
  /** Whether yaw must be followed exactly (walking along a path) or may turn smoothly. */
  yawExact: boolean;
  state: CharState;
  /** Monotonic distance walked; the gait phase is derived from it so feet never slide. */
  walkDistance: number;
  /** Distance along the scroll path (for the follow camera). */
  pathDist: number;
  /** Ground speed in m/s (signed: negative when scrolling back). */
  speed: number;
  sit: number;
  waveT: number;
  look: number;
  smile: number;
  bubble: boolean;
  /** Walking away from the camera (scroll part) rather than toward it (intro). */
  away: boolean;
}

export interface Shot {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  indoor: number;
}

export function createPose(): CharacterPose {
  return { position: new THREE.Vector3(), yaw: 0, yawExact: false, state: "Idle", walkDistance: 0, pathDist: 0, speed: 0, sit: 0, waveT: -1, look: 0, smile: 0, bubble: false, away: false };
}

export function createShot(): Shot {
  return { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: cine.scene3d.camera.fov, indoor: 0 };
}

const v = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);

/** Trapezoid velocity profile on 0..1: accelerate over `e`, cruise, decelerate over `e`. */
function trapezoid(u: number, e: number): number {
  u = clamp(u);
  if (e <= 0) return u;
  const vmax = 1 / (1 - e);
  if (u < e) return (0.5 * vmax * u * u) / e;
  if (u > 1 - e) {
    const r = 1 - u;
    return 1 - (0.5 * vmax * r * r) / e;
  }
  return vmax * (u - e / 2);
}

/** Derivative of trapezoid() with respect to u. */
function trapezoidSpeed(u: number, e: number): number {
  if (u <= 0 || u >= 1) return 0;
  const vmax = 1 / (1 - e);
  if (u < e) return (vmax * u) / e;
  if (u > 1 - e) return (vmax * (1 - u)) / e;
  return vmax;
}

export interface PanelLayout {
  header: THREE.Vector3;
  items: THREE.Vector3[];
}

/** Floating glass panel positions around the desk (shared by the panels and the camera). */
export function panelLayout(n: number, aspect: number): PanelLayout {
  const P = cine.scene3d.panels;
  const portrait = aspect < 1;
  // Narrower screens pull the two columns in so they stay in frame.
  const offset = P.columnOffset * clamp(aspect / 1.6, 0.62, 1);
  if (portrait) {
    return {
      header: new THREE.Vector3(P.planeX, P.headerY + 0.35, P.centerZ),
      items: Array.from({ length: n }, () => new THREE.Vector3(P.planeX, P.top + 0.3, P.centerZ)),
    };
  }
  return {
    header: new THREE.Vector3(P.planeX, P.headerY, P.centerZ),
    items: Array.from({ length: n }, (_, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      return new THREE.Vector3(P.planeX, P.top - row * P.rowGap, P.centerZ + (col === 0 ? -1 : 1) * offset);
    }),
  };
}

/**
 * The 3D story. Maps the intro clock (seconds since the hero reveal) and the scroll position
 * `s` (vh, same segments as the 2D version) to the character pose and the camera shot.
 */
export class Story {
  readonly seg: Segments;
  readonly path: THREE.CatmullRomCurve3;
  readonly pathLength: number;
  readonly introDistance: number;
  readonly items: number;
  private doorDist: number;

  constructor(items: number) {
    this.items = items;
    this.seg = getSegments(items);
    const S = cine.scene3d.story;
    this.path = new THREE.CatmullRomCurve3(S.waypoints.map(v), false, "centripetal");
    this.path.arcLengthDivisions = 400;
    this.path.updateArcLengths();
    this.pathLength = this.path.getLength();
    this.introDistance = v(cine.scene3d.intro.start).distanceTo(v(cine.scene3d.intro.hero));
    // Path distance of the point closest to the doorway (for the follow camera's side offset).
    const W = cine.scene3d.world;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i <= 200; i++) {
      const p = this.path.getPointAt(i / 200, tmpA);
      const d = Math.hypot(p.x - W.facadeX, p.z - W.doorZ);
      if (d < bestD) {
        bestD = d;
        best = (i / 200) * this.pathLength;
      }
    }
    this.doorDist = best;
  }

  /** Timestamps of the intro for a wave of the given length. */
  introTimes(waveSeconds: number): { walkStart: number; walkEnd: number; waveStart: number; waveEnd: number } {
    const I = cine.scene3d.intro;
    const accel = 0.5;
    const walkDur = this.introDistance / cine.scene3d.character.walkSpeed + accel;
    const walkStart = I.idleBeforeWalk;
    const walkEnd = walkStart + walkDur;
    const waveStart = walkEnd + I.stopPause;
    return { walkStart, walkEnd, waveStart, waveEnd: waveStart + waveSeconds };
  }

  /** Scroll vh where the walk away starts / ends. */
  walkRange(): [number, number] {
    const S = cine.scene3d.story;
    const w = this.seg.walk;
    const st = this.seg.settle;
    return [w.start + (w.end - w.start) * S.walkStart, st.start + (st.end - st.start) * S.arrive];
  }

  /** Point on the scroll path, extrapolated along the end tangents beyond 0..length. */
  pathPoint(d: number, out: THREE.Vector3): THREE.Vector3 {
    const L = this.pathLength;
    if (d < 0) {
      this.path.getTangentAt(0, tmpC);
      return this.path.getPointAt(0, out).addScaledVector(tmpC, d);
    }
    if (d > L) {
      this.path.getTangentAt(1, tmpC);
      return this.path.getPointAt(1, out).addScaledVector(tmpC, d - L);
    }
    return this.path.getPointAt(d / L, out);
  }

  characterAt(s: number, introT: number, waveSeconds: number, out: CharacterPose): CharacterPose {
    const I = cine.scene3d.intro;
    const C = cine.scene3d.character;
    const S = cine.scene3d.story;
    const times = this.introTimes(waveSeconds);
    const [walkFrom, walkTo] = this.walkRange();
    const start = tmpA.set(...I.start);
    const hero = tmpB.set(...I.hero);
    const camHero = cine.scene3d.camera.hero.pos;
    const faceCamera = Math.atan2(camHero[0] - hero.x, camHero[2] - hero.z);
    out.waveT = -1;
    out.sit = 0;
    out.speed = 0;
    out.yawExact = false;
    out.bubble = false;
    out.away = false;

    // Intro (time based) — only while scroll is still in the hero part.
    if (introT < times.waveEnd + 0.01 && s < walkFrom) {
      const t = introT;
      const walkDur = times.walkEnd - times.walkStart;
      const u = clamp((t - times.walkStart) / walkDur);
      const e = 0.5 / walkDur;
      const d = trapezoid(u, e) * this.introDistance;
      out.position.copy(start).lerp(hero, d / this.introDistance);
      out.walkDistance = d;
      out.pathDist = 0;
      out.speed = t > times.walkStart && t < times.walkEnd ? (trapezoidSpeed(u, e) * this.introDistance) / walkDur : 0;
      if (t < times.walkEnd) {
        out.yaw = Math.atan2(hero.x - start.x, hero.z - start.z);
        out.yawExact = t > times.walkStart;
        out.state = t > times.walkStart ? "Walk" : "Idle";
      } else {
        out.yaw = faceCamera;
        out.state = "Idle";
      }
      if (t >= times.waveStart && t < times.waveEnd) {
        out.state = "Wave";
        out.waveT = t - times.waveStart;
      }
      out.look = smoothstep(times.walkEnd - 1, times.walkEnd + 0.3, t);
      out.smile = smoothstep(times.waveStart - 0.4, times.waveStart + 0.4, t);
      out.bubble = t >= times.waveStart + C.bubbleAt * waveSeconds;
      return out;
    }

    // Scroll story.
    const heroT = local(this.seg.hero, s);
    out.look = 1 - smoothstep(0.6, 1, heroT);
    out.smile = 1 - smoothstep(0.7, 1, heroT);
    out.bubble = introT >= times.waveStart + C.bubbleAt * waveSeconds;
    const L = this.pathLength;
    if (s <= walkFrom) {
      out.position.copy(hero);
      out.walkDistance = this.introDistance;
      out.pathDist = 0;
      const turnAt = this.seg.walk.start + (this.seg.walk.end - this.seg.walk.start) * S.turnStart;
      if (s > turnAt) {
        this.path.getTangentAt(0, tmpC);
        out.yaw = Math.atan2(tmpC.x, tmpC.z);
      } else {
        out.yaw = faceCamera;
      }
      out.state = "Idle";
      return out;
    }
    const u = invLerp(walkFrom, walkTo, s);
    const d = trapezoid(u, S.walkEase) * L;
    out.pathDist = d;
    out.walkDistance = this.introDistance + d;
    this.pathPoint(d, out.position);
    if (s < walkTo) {
      this.path.getTangentAt(clamp(d / L), tmpC);
      out.yaw = Math.atan2(tmpC.x, tmpC.z);
      out.yawExact = true;
      out.state = "Walk";
      out.away = true;
      return out;
    }
    // Arrived: face the desk, sit, then type.
    out.yaw = (S.deskYawDeg * Math.PI) / 180;
    const st = this.seg.settle;
    const sitFrom = st.start + (st.end - st.start) * S.sitStart;
    const sitTo = st.start + (st.end - st.start) * S.sitEnd;
    out.sit = invLerp(sitFrom, sitTo, s);
    if (s < sitFrom) out.state = "Idle";
    else if (s < this.seg.experience.start && out.sit < 1) out.state = "Sit";
    else {
      out.state = "Type";
      out.sit = 1;
    }
    return out;
  }

  cameraAt(s: number, introT: number, pose: CharacterPose, aspect: number, activeF: number, out: Shot): Shot {
    const K = cine.scene3d.camera;
    const W = cine.scene3d.world;
    const frame = clamp((aspect - 0.75) / (1.6 - 0.75));
    const heroPt = tmpA.set(...cine.scene3d.intro.hero);

    // Hero shot (with the look target pulled toward the character on narrow screens).
    const h = sineInOut(local(this.seg.hero, s));
    const pos = out.pos.set(...K.hero.pos).lerp(tmpB.set(...K.heroEnd.pos), h);
    const look = out.look.set(...K.hero.look).lerp(tmpB.set(...K.heroEnd.look), h);
    look.x = lerp(heroPt.x, look.x, frame);
    let fov = lerp(K.hero.fov, K.heroEnd.fov, h);

    // Intro glide toward the character.
    const glide = sineInOut(clamp(introT / cine.scene3d.intro.glideSeconds));
    if (glide < 1 && s < 1) {
      const startLook = tmpB.set(...K.introStart.look);
      startLook.x = lerp(heroPt.x, startLook.x, frame);
      pos.lerp(tmpC.set(...K.introStart.pos), 1 - glide);
      look.lerp(startLook, 1 - glide);
      fov = lerp(K.introStart.fov, fov, glide);
    }
    if (s < 1) {
      // Track the walking character a little.
      look.addScaledVector(tmpC.copy(pose.position).sub(heroPt), K.introTrack);
    }

    // Follow cam along the character's path.
    const wf = smoothstep(K.followIn[0], K.followIn[1], local(this.seg.walk, s));
    if (wf > 0) {
      const F = K.follow;
      const d = pose.pathDist;
      const camP = this.pathPoint(d - F.back, tmpB);
      this.path.getTangentAt(clamp((d - F.back) / this.pathLength), tmpC);
      const side = tmpC.cross(up).normalize();
      const nearDoor = 1 - smoothstep(this.doorDist - 3, this.doorDist - 0.8, d) + smoothstep(this.doorDist + 3, this.doorDist + 5, d) * 0.5;
      camP.addScaledVector(side, F.side * clamp(nearDoor));
      camP.y = F.height;
      pos.lerp(camP, wf);
      const lookP = this.pathPoint(d + F.lookAhead, tmpB);
      lookP.y = F.lookHeight;
      look.lerp(lookP, wf);
      fov = lerp(fov, F.fov, wf);
    }

    // Desk shot: slow orbit while the panels are read; look leans toward the active panel.
    const wd = smoothstep(K.deskIn[0], K.deskIn[1], local(this.seg.settle, s));
    if (wd > 0) {
      const D = K.desk;
      const center = tmpB.set(...D.center);
      const a = (lerp(D.angleStartDeg, D.angleEndDeg, sineInOut(local(this.seg.experience, s))) * Math.PI) / 180;
      const camP = tmpC.set(center.x + Math.cos(a) * D.radius, center.y + D.height, center.z + Math.sin(a) * D.radius);
      pos.lerp(camP, wd);
      const layout = panelLayout(this.items, aspect);
      const lookP = center.clone();
      if (activeF >= 0 && layout.items.length > 0) {
        const i0 = Math.floor(activeF);
        const i1 = Math.min(layout.items.length - 1, i0 + 1);
        const target = layout.items[clamp(i0, 0, layout.items.length - 1)].clone().lerp(layout.items[i1], activeF - i0);
        lookP.lerp(target, D.lookToPanel * smoothstep(0, 0.15, local(this.seg.experience, s)));
      }
      look.lerp(lookP, wd);
      fov = lerp(fov, D.fov, wd);
    }

    // Exit: rise and pull back into the clouds.
    const c = sineInOut(local(this.seg.cloud, s));
    if (c > 0) {
      const back = tmpB.subVectors(pos, look).setY(0).normalize();
      pos.addScaledVector(back, K.exit.pullBack * c);
      pos.y += K.exit.rise * c;
      look.y += K.exit.rise * 0.6 * c;
      fov = lerp(fov, K.exit.fov, c);
    }

    out.fov = fov;
    out.indoor = smoothstep(W.facadeX - 0.5, W.facadeX + 0.8, pos.x);
    return out;
  }

  /** Sampled path and camera positions for the debug view. */
  debugLines(): { path: THREE.Vector3[]; camera: THREE.Vector3[] } {
    const pose = createPose();
    const shot = createShot();
    const cam: THREE.Vector3[] = [];
    const total = this.seg.total;
    for (let i = 0; i <= 240; i++) {
      const s = (i / 240) * total;
      this.characterAt(s, 1e3, 2.6, pose);
      this.cameraAt(s, 1e3, pose, 1.78, -1, shot);
      cam.push(shot.pos.clone());
    }
    return { path: this.path.getPoints(160), camera: cam };
  }
}
