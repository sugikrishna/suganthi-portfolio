import * as THREE from "three";
import { cine, type Vec3 } from "@/lib/config/cinematics";
import { clamp, deg, fract, invLerp, lerp, sineInOut, smoothstep } from "@/lib/math";

/* ------------------------------------------------------------------ */
/* Segments                                                            */
/* ------------------------------------------------------------------ */

export interface Range {
  start: number;
  end: number;
}

export interface Segments {
  hero: Range;
  walk: Range;
  doorway: Range;
  settle: Range;
  experience: Range;
  cloud: Range;
  items: number;
  total: number;
}

export function getSegments(items: number): Segments {
  const L = cine.scroll.lengthsVh;
  let at = 0;
  const take = (len: number): Range => {
    const r = { start: at, end: at + len };
    at += len;
    return r;
  };
  const hero = take(L.hero);
  const walk = take(L.walk);
  const doorway = take(L.doorway);
  const settle = take(L.settle);
  const experience = take(L.experienceItem * items);
  const cloud = take(L.cloud);
  return { hero, walk, doorway, settle, experience, cloud, items, total: at };
}

export const local = (r: Range, s: number): number => invLerp(r.start, r.end, s);
export const at = (r: Range, t: number): number => lerp(r.start, r.end, t);

/** Rest points (vh) used for soft snapping and timeline labels. */
export function restPoints(seg: Segments): { name: string; s: number }[] {
  const pts = [
    { name: "hero", s: seg.hero.start },
    { name: "office", s: at(seg.settle, cine.phases.officeLabel) },
  ];
  for (let i = 0; i < seg.items; i++) {
    pts.push({ name: `exp-${i}`, s: itemSnap(seg, i) });
  }
  return pts;
}

export function itemSnap(seg: Segments, i: number): number {
  return seg.experience.start + cine.scroll.lengthsVh.experienceItem * (i + cine.phases.itemSnap);
}

export function activeItemAt(seg: Segments, s: number): number {
  if (s < seg.experience.start + cine.scroll.lengthsVh.experienceItem * cine.phases.itemReveal - 1e-3) return -1;
  const i = Math.floor((s - seg.experience.start) / cine.scroll.lengthsVh.experienceItem - cine.phases.itemReveal + 1e-6);
  return clamp(i, 0, seg.items - 1);
}

/* ------------------------------------------------------------------ */
/* Paths                                                               */
/* ------------------------------------------------------------------ */

export class Polyline {
  readonly points: THREE.Vector3[];
  readonly cumulative: number[];
  readonly length: number;

  constructor(points: THREE.Vector3[]) {
    this.points = points;
    this.cumulative = [0];
    for (let i = 1; i < points.length; i++) {
      this.cumulative.push(this.cumulative[i - 1] + points[i].distanceTo(points[i - 1]));
    }
    this.length = this.cumulative[this.cumulative.length - 1];
  }

  private segmentAt(d: number): number {
    const dd = clamp(d, 0, this.length);
    for (let i = 1; i < this.cumulative.length; i++) {
      if (dd <= this.cumulative[i]) return i;
    }
    return this.cumulative.length - 1;
  }

  pointAt(d: number, out = new THREE.Vector3()): THREE.Vector3 {
    const i = this.segmentAt(d);
    const a = this.cumulative[i - 1];
    const b = this.cumulative[i];
    return out.lerpVectors(this.points[i - 1], this.points[i], invLerp(a, b, clamp(d, 0, this.length)));
  }

  dirAt(d: number, out = new THREE.Vector3()): THREE.Vector3 {
    const i = this.segmentAt(d);
    return out.subVectors(this.points[i], this.points[i - 1]).normalize();
  }
}

export const v3 = (v: Vec3): THREE.Vector3 => new THREE.Vector3(v[0], v[1], v[2]);
export const officeWorld = (localPos: Vec3): THREE.Vector3 => v3(cine.world.officeOrigin).add(v3(localPos));

/* ------------------------------------------------------------------ */
/* Avatar clip metadata used by the mapping table                      */
/* ------------------------------------------------------------------ */

export type ClipName =
  | "wave_front"
  | "turn_to_door"
  | "walk_back_loop"
  | "walk_side_loop"
  | "stop_turn_to_camera"
  | "idle_loop"
  | "look_left"
  | "look_right";

export const CLIP_NAMES: ClipName[] = [
  "wave_front",
  "turn_to_door",
  "walk_back_loop",
  "walk_side_loop",
  "stop_turn_to_camera",
  "idle_loop",
  "look_left",
  "look_right",
];

export interface ClipMeta {
  frameCount: number;
  fps: number;
  loop: boolean;
  /** Frames where a foot is planted (walk clips). */
  contacts: number[];
  /** Metres travelled per full loop of the clip (walk clips). */
  strideMeters: number;
  facing: "left" | "right";
}

export type ClipMetaMap = Record<ClipName, ClipMeta>;

/* ------------------------------------------------------------------ */
/* Mapping table: ONE scroll value -> clip, frame and world position   */
/* ------------------------------------------------------------------ */

type EntryKind = "time-hero" | "frames" | "walk" | "time-idle";

interface MappingEntry {
  kind: EntryKind;
  range: Range;
  clip: ClipName;
  path?: Polyline;
  position?: THREE.Vector3;
}

export interface AvatarPose {
  position: THREE.Vector3;
  clip: ClipName;
  frame: number;
  flipX: boolean;
  /** Scroll-driven crossfade into the next clip at a matching pose. */
  next: { clip: ClipName; frame: number; flipX: boolean; weight: number } | null;
  /** Time-driven modes resolved by the sprite. */
  timeMode: "hero" | "idle" | null;
  /** Blend weight from the time-driven pose into a scroll pose (start of turn). */
  fromTimeWeight: number;
  /** Blend weight from the scroll pose into the time-driven idle (end of stop-turn). */
  toTimeWeight: number;
  /** Walk cycle phase (cycles) for the camera bob, or null when not walking. */
  walkCycle: number | null;
  walking: boolean;
  heading: THREE.Vector3;
}

export interface CameraShot {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
  tiltDeg: number;
  /** Indoor amount 0..1 (bokeh scale, ambient, exposure logic). */
  indoor: number;
}

export interface LightState {
  sunAmount: number;
  keyLight: number;
  experienceT: number;
  cloud: number;
  panel: number;
  heroText: number;
  hint: number;
  ring: number;
  bubbleAllowed: boolean;
}

export class Director {
  readonly seg: Segments;
  readonly meta: ClipMetaMap;
  readonly walkBackPath: Polyline;
  readonly walkSidePath: Polyline;
  readonly entries: MappingEntry[];
  readonly posCurve: THREE.CatmullRomCurve3;
  readonly lookCurve: THREE.CatmullRomCurve3;
  readonly fovs: number[];
  private readonly knot: { k1: number; walkFirst: number; walkLast: number; k4a: number; k4b: number; k5: number; k5c: number; k6: number };
  private readonly tmp = new THREE.Vector3();

  constructor(items: number, meta: ClipMetaMap) {
    this.seg = getSegments(items);
    this.meta = meta;
    const w = cine.world;
    this.walkBackPath = new Polyline([v3(w.avatarStart), v3(w.door), v3(w.insideDoor)]);
    this.walkSidePath = new Polyline([v3(w.insideDoor), officeWorld(w.officeStand)]);

    const seg = this.seg;
    const turnEnd = at(seg.walk, cine.phases.turnFraction);
    const sideEnd = at(seg.settle, cine.phases.walkSideEnd);
    const stopEnd = at(seg.settle, cine.phases.stopTurnEnd);
    this.entries = [
      { kind: "time-hero", range: { start: seg.hero.start, end: seg.walk.start }, clip: "idle_loop", position: v3(w.avatarStart) },
      { kind: "frames", range: { start: seg.walk.start, end: turnEnd }, clip: "turn_to_door", position: v3(w.avatarStart) },
      { kind: "walk", range: { start: turnEnd, end: seg.doorway.end }, clip: "walk_back_loop", path: this.walkBackPath },
      { kind: "walk", range: { start: seg.settle.start, end: sideEnd }, clip: "walk_side_loop", path: this.walkSidePath },
      { kind: "frames", range: { start: sideEnd, end: stopEnd }, clip: "stop_turn_to_camera", position: officeWorld(w.officeStand) },
      { kind: "time-idle", range: { start: stopEnd, end: seg.total }, clip: "idle_loop", position: officeWorld(w.officeStand) },
    ];

    /* ---- camera knots ---- */
    const c = cine.camera;
    const pos: THREE.Vector3[] = [];
    const look: THREE.Vector3[] = [];
    const fovs: number[] = [];
    const push = (p: THREE.Vector3, l: THREE.Vector3, f: number) => {
      const prev = pos[pos.length - 1];
      if (prev && prev.distanceToSquared(p) < 1e-6) p.x += 0.02;
      pos.push(p);
      look.push(l);
      fovs.push(f);
      return pos.length - 1;
    };
    const k1 = push(v3(c.k1.pos), v3(c.k1.look), c.k1.fov);
    const walkLen = this.walkBackPath.length;
    const n = Math.max(2, Math.ceil(walkLen / c.k2.knotSpacing) + 1);
    let walkFirst = -1;
    let walkLast = -1;
    for (let i = 0; i < n; i++) {
      const d = (walkLen * i) / (n - 1);
      const p = this.walkBackPath.pointAt(d);
      const idx = push(p.clone().add(v3(c.k2.offset)), p.clone().add(v3(c.k2.lookOffset)), i === n - 1 ? c.k3.fovEnd : c.k2.fov);
      if (i === 0) walkFirst = idx;
      walkLast = idx;
    }
    const k4Pos = officeWorld(c.k4.pos);
    const k4Look = officeWorld(c.k4.look);
    const panHalf = deg(c.k4.panDeg) / 2;
    const rotLook = (angle: number) => {
      const dir = k4Look.clone().sub(k4Pos);
      dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
      return k4Pos.clone().add(dir);
    };
    const k4a = push(k4Pos.clone(), rotLook(panHalf), c.k4.fov);
    const panShift = new THREE.Vector3(0.12, 0, 0);
    const k4b = push(k4Pos.clone().add(panShift), rotLook(-panHalf).add(panShift), c.k4.fov);
    const k5Pos = officeWorld(c.k5.pos);
    const k5Look = officeWorld(c.k5.look);
    const k5 = push(k5Pos, k5Look, c.k5.fov);
    const fwd = k5Look.clone().sub(k5Pos).normalize();
    const k5c = push(k5Pos.clone().addScaledVector(fwd, c.k5.driftCloser), k5Look.clone(), c.k5.fov);
    const dollyDir = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
    const k6Pos = pos[k5c].clone().addScaledVector(dollyDir, c.k6.dolly);
    const k6 = push(k6Pos, k5Look.clone().addScaledVector(dollyDir, c.k6.dolly + 2), c.k6.fovEnd);
    this.knot = { k1, walkFirst, walkLast, k4a, k4b, k5, k5c, k6 };
    this.posCurve = new THREE.CatmullRomCurve3(pos, false, "centripetal", c.curveAlpha);
    this.lookCurve = new THREE.CatmullRomCurve3(look, false, "centripetal", c.curveAlpha);
    this.fovs = fovs;
  }

  /* ----------------------------- avatar ----------------------------- */

  private walkDistance(entry: MappingEntry, s: number): number {
    const path = entry.path as Polyline;
    return sineInOut(local(entry.range, s)) * path.length;
  }

  private walkFrame(clip: ClipName, d: number): { frame: number; cycle: number } {
    const m = this.meta[clip];
    const phase0 = (m.contacts[0] ?? 0) / m.frameCount;
    const cycle = d / Math.max(0.05, m.strideMeters);
    return { frame: fract(cycle + phase0) * m.frameCount, cycle };
  }

  private flipFor(clip: ClipName, path: Polyline, s: number): boolean {
    const m = this.meta[clip];
    if (clip !== "walk_side_loop") return false;
    const shot = this.cameraAt(s);
    const fwd = shot.look.clone().sub(shot.pos).normalize();
    const right = fwd.cross(new THREE.Vector3(0, 1, 0)).normalize();
    const movingRight = path.dirAt(path.length * 0.5).dot(right) > 0;
    return movingRight !== (m.facing === "right");
  }

  private evalEntry(e: MappingEntry, s: number): { clip: ClipName; frame: number; position: THREE.Vector3; flipX: boolean; cycle: number | null; heading: THREE.Vector3 } {
    if (e.kind === "walk" && e.path) {
      const d = this.walkDistance(e, s);
      const { frame, cycle } = this.walkFrame(e.clip, d);
      return { clip: e.clip, frame, position: e.path.pointAt(d), flipX: this.flipFor(e.clip, e.path, s), cycle, heading: e.path.dirAt(d) };
    }
    const m = this.meta[e.clip];
    const frame = e.kind === "frames" ? local(e.range, s) * (m.frameCount - 1) : 0;
    return { clip: e.clip, frame, position: (e.position as THREE.Vector3).clone(), flipX: false, cycle: null, heading: new THREE.Vector3(0, 0, 1) };
  }

  /** Length (vh) of the crossfade at the end of an entry: crossfadeFrames worth of that clip. */
  private blendLen(e: MappingEntry): number {
    const frames = cine.avatar.crossfadeFrames;
    const m = this.meta[e.clip];
    const len = e.range.end - e.range.start;
    if (e.kind === "frames") return (len * frames) / Math.max(1, m.frameCount);
    if (e.kind === "walk" && e.path) {
      const dBlend = (m.strideMeters * frames) / m.frameCount;
      const y = clamp(1 - dBlend / e.path.length);
      const t = Math.acos(1 - 2 * y) / Math.PI;
      return len * (1 - t);
    }
    return 0;
  }

  avatarAt(s: number): AvatarPose {
    const es = this.entries;
    let idx = es.findIndex((e) => s >= e.range.start && s < e.range.end);
    if (idx < 0) {
      // In the gap between doorway end and settle start (none by default) or past the end.
      idx = s >= es[es.length - 1].range.start ? es.length - 1 : es.findIndex((e) => s < e.range.start) - 1;
      idx = clamp(idx, 0, es.length - 1);
    }
    const e = es[idx];
    const base = this.evalEntry(e, clamp(s, e.range.start, e.range.end));
    const pose: AvatarPose = {
      position: base.position,
      clip: base.clip,
      frame: base.frame,
      flipX: base.flipX,
      next: null,
      timeMode: e.kind === "time-hero" ? "hero" : e.kind === "time-idle" ? "idle" : null,
      fromTimeWeight: 0,
      toTimeWeight: 0,
      walkCycle: base.cycle,
      walking: e.kind === "walk" && base.cycle !== null,
      heading: base.heading,
    };
    if (e.kind === "frames" || e.kind === "walk") {
      const bl = this.blendLen(e);
      const nextE = es[idx + 1];
      if (bl > 0 && nextE && s > e.range.end - bl) {
        const w = smoothstep(e.range.end - bl, e.range.end, s);
        if (nextE.kind === "time-idle" || nextE.kind === "time-hero") {
          pose.toTimeWeight = w;
        } else {
          const nb = this.evalEntry(nextE, nextE.range.start);
          pose.next = { clip: nb.clip, frame: nb.frame, flipX: nb.flipX, weight: w };
        }
      }
      const prevE = es[idx - 1];
      if (prevE && prevE.kind === "time-hero" && e.kind === "frames") {
        pose.fromTimeWeight = 1 - smoothstep(e.range.start, e.range.start + bl, s);
      }
    }
    return pose;
  }

  /* ----------------------------- camera ----------------------------- */

  /** Fractional knot index for a scroll value. Each shot is eased once ("sine.inOut"). */
  knotAt(s: number): number {
    const seg = this.seg;
    const k = this.knot;
    const turnEnd = at(seg.walk, cine.phases.turnFraction);
    if (s < seg.walk.start) return k.k1;
    if (s < turnEnd) return lerp(k.k1, k.walkFirst, sineInOut(invLerp(seg.walk.start, turnEnd, s)));
    if (s < seg.doorway.end) {
      const walkEntry = this.entries[2];
      const d = this.walkDistance(walkEntry, s);
      return k.walkFirst + (d / this.walkBackPath.length) * (k.walkLast - k.walkFirst);
    }
    const arrive = at(seg.settle, cine.phases.establishArrive);
    if (s < arrive) return lerp(k.walkLast, k.k4a, sineInOut(invLerp(seg.settle.start, arrive, s)));
    if (s < seg.settle.end) return lerp(k.k4a, k.k4b, sineInOut(invLerp(arrive, seg.settle.end, s)));
    const frameAt = seg.experience.start + cine.scroll.lengthsVh.experienceItem * cine.phases.experienceFrameArrive;
    if (s < frameAt) return lerp(k.k4b, k.k5, sineInOut(invLerp(seg.experience.start, frameAt, s)));
    if (s < seg.experience.end) return lerp(k.k5, k.k5c, sineInOut(invLerp(frameAt, seg.experience.end, s)));
    return lerp(k.k5c, k.k6, sineInOut(local(seg.cloud, s)));
  }

  cameraAt(s: number, out?: CameraShot): CameraShot {
    const u = this.knotAt(s);
    const n = this.fovs.length - 1;
    const t = clamp(u / n);
    const shot: CameraShot = out ?? { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: cine.camera.fov, tiltDeg: 0, indoor: 0 };
    this.posCurve.getPoint(t, shot.pos);
    this.lookCurve.getPoint(t, shot.look);
    const i0 = Math.floor(u);
    const i1 = Math.min(n, i0 + 1);
    shot.fov = lerp(this.fovs[i0], this.fovs[i1], u - i0);
    const c = cine.camera;
    const seg = this.seg;
    shot.tiltDeg = 0;
    if (s >= seg.doorway.start && s < seg.doorway.end) {
      const dt = local(seg.doorway, s);
      shot.fov = dt < 0.5 ? lerp(c.k2.fov, c.k3.fovPeak, sineInOut(dt * 2)) : lerp(c.k3.fovPeak, c.k3.fovEnd, sineInOut((dt - 0.5) * 2));
      shot.tiltDeg = Math.sin(Math.PI * dt) * c.k3.tiltDeg;
    }
    if (s >= seg.cloud.start) {
      shot.fov = lerp(c.k6.fovStart, c.k6.fovEnd, sineInOut(local(seg.cloud, s)));
    }
    shot.indoor = smoothstep(0.35, 0.75, local(seg.doorway, s));
    return shot;
  }

  /** Doorway local progress 0..1 (for lens breathing). */
  doorwayT(s: number): number {
    return local(this.seg.doorway, s);
  }

  lightAt(s: number): LightState {
    const seg = this.seg;
    const p = cine.phases;
    const heroT = local(seg.hero, s);
    return {
      sunAmount: 1 - smoothstep(0.3, 0.8, local(seg.doorway, s)),
      keyLight: smoothstep(p.keyLightRamp[0], p.keyLightRamp[1], local(seg.doorway, s)) * 0.6 + smoothstep(0, 0.4, local(seg.settle, s)) * 0.4,
      experienceT: local(seg.experience, s),
      cloud: smoothstep(p.cloudFill[0], p.cloudFill[1], local(seg.cloud, s)),
      panel: smoothstep(p.panelIn[0], p.panelIn[1], local(seg.settle, s)) * (1 - smoothstep(p.panelOut[0], p.panelOut[1], local(seg.cloud, s))),
      heroText: 1 - smoothstep(p.heroTextOut[0], p.heroTextOut[1], heroT),
      hint: 1 - smoothstep(p.heroHintOut[0], p.heroHintOut[1], heroT),
      ring: 1 - smoothstep(p.ringFadeWalk[0], p.ringFadeWalk[1], local(seg.walk, s)),
      bubbleAllowed: heroT < p.bubbleHideHero,
    };
  }

  /** Sampled lines for the debug view. */
  debugLines(samples = 240): { pos: THREE.Vector3[]; look: THREE.Vector3[] } {
    return { pos: this.posCurve.getPoints(samples), look: this.lookCurve.getPoints(samples) };
  }

  /** Camera position helper to reuse a vector. */
  scratch(): THREE.Vector3 {
    return this.tmp;
  }
}
