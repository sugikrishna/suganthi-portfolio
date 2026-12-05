"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { fetchAssetIndex } from "@/lib/assets";
import { cine } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";
import { clamp, damp, deg, rng } from "@/lib/math";
import { useStore } from "@/lib/store";
import { loadGlbRig } from "@/lib/three/glbRig";
import { StateBlender, type Rig } from "@/lib/three/rig";
import { createStandIn } from "@/lib/three/standIn";
import { state3d } from "@/lib/three/state3d";
import type { CharState } from "@/lib/three/story";

export const AVATAR_GLB = "/models/avatar.glb";

const ray = new THREE.Vector3();
const local = new THREE.Vector3();
const anchor = new THREE.Vector3();
const camRight = new THREE.Vector3();
const camUp = new THREE.Vector3();
const camFwd = new THREE.Vector3();

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The character: loads /models/avatar.glb if it exists (else the stand-in), then each frame places
 * it on the story path, crossfades animation states (0.4 s), syncs the gait to distance walked so
 * the feet do not slide, and drives blinking, smiling and eyes that follow the pointer.
 */
export default function Character() {
  const group = useRef<THREE.Group>(null);
  const [rig, setRig] = useState<Rig | null>(null);
  const blender = useMemo(() => new StateBlender("Idle"), []);
  const live = useRef({ yaw: 0, first: true, lastDist: 0, speed: 0, still: 0, lookYaw: 0, lookPitch: 0, smile: 0, blinkAt: 3, blinkStart: -1, waved: -1 });
  const random = useMemo(() => rng(17), []);

  useEffect(() => {
    let alive = true;
    let made: Rig | null = null;
    const st = useStore.getState();
    st.addTask("avatar3d", 6);
    fetchAssetIndex().then(async (index) => {
      let r: Rig;
      if (index.has(AVATAR_GLB)) {
        try {
          r = await loadGlbRig(AVATAR_GLB, (p) => useStore.getState().progressTask("avatar3d", p * 0.95));
        } catch (err) {
          console.warn("avatar.glb failed to load; using the stand-in.", err);
          r = createStandIn();
        }
      } else {
        r = createStandIn();
      }
      if (!alive) {
        r.dispose();
        return;
      }
      made = r;
      state3d.rigSource = r.source;
      state3d.waveSeconds = r.waveSeconds;
      useStore.getState().progressTask("avatar3d", 1);
      setRig(r);
    });
    return () => {
      alive = false;
      made?.dispose();
    };
  }, []);

  useFrame((state, dtRaw) => {
    const g = group.current;
    if (!rig || !g) return;
    const dt = Math.min(dtRaw, 1 / 20);
    const C = cine.scene3d.character;
    const pose = state3d.pose;
    const st = useStore.getState();
    const t = state.clock.elapsedTime;
    const L = live.current;

    // Position and heading (rate-limited turns; exact heading while walking a path).
    g.position.copy(pose.position);
    if (L.first) {
      L.yaw = pose.yaw;
      L.lastDist = pose.walkDistance;
    }
    const diff = wrap(pose.yaw - L.yaw);
    const maxStep = deg(C.turnRateDeg) * dt * (pose.yawExact ? 3 : 1);
    L.yaw = wrap(L.yaw + clamp(diff, -maxStep, maxStep));
    g.rotation.y = L.yaw;

    // Gait phase straight from distance walked (feet stay planted); speed for walk → idle.
    let dDist = pose.walkDistance - L.lastDist;
    if (Math.abs(dDist) > 1.5) dDist = 0;
    L.lastDist = pose.walkDistance;
    L.speed = damp(L.speed, dt > 0 ? dDist / dt : 0, 0.12, dt);
    let target: CharState = pose.state;
    if (target === "Walk") {
      L.still = Math.abs(L.speed) < C.idleBelowSpeed ? L.still + dt : 0;
      if (L.still > C.idleHoldSeconds) target = "Idle";
    } else {
      L.still = 0;
    }
    if (L.first) blender.snap(target);
    const weights = blender.update(target, dt, C.fadeSeconds);
    const phase = pose.walkDistance / rig.cycleMeters;

    // Eyes (and a little of the head) follow the pointer: aim at a point just in front of the lens.
    rig.headWorld(anchor);
    ray.set(st.pointer.x, st.pointer.y, 0.5).unproject(state.camera).sub(state.camera.position).normalize();
    local.copy(state.camera.position).addScaledVector(ray, 0.6).sub(anchor);
    local.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -L.yaw);
    const yawT = Math.atan2(local.x, local.z);
    const pitchT = Math.atan2(local.y, Math.hypot(local.x, local.z));
    const facing = Math.abs(yawT) < deg(100) ? 1 : 0;
    const w = pose.look * facing;
    L.lookYaw = damp(L.lookYaw, clamp(yawT, -deg(C.eyeYawDeg), deg(C.eyeYawDeg)) * w, C.lookDamp, dt);
    L.lookPitch = damp(L.lookPitch, clamp(pitchT, -deg(C.eyePitchDeg), deg(C.eyePitchDeg)) * w, C.lookDamp, dt);

    // Blink every few seconds; smile eases in and out.
    if (t >= L.blinkAt && L.blinkStart < 0) L.blinkStart = t;
    let blink = 0;
    if (L.blinkStart >= 0) {
      const k = (t - L.blinkStart) / C.blinkSeconds;
      blink = k < 0.5 ? k * 2 : Math.max(0, 2 - k * 2);
      if (k >= 1) {
        L.blinkStart = -1;
        L.blinkAt = t + C.blinkEvery[0] + random() * (C.blinkEvery[1] - C.blinkEvery[0]);
      }
    }
    L.smile = damp(L.smile, pose.smile, 0.25, dt);

    rig.update({ weights, gaitPhase: phase, waveT: pose.waveT, sit: pose.sit, time: t, lookYaw: L.lookYaw, lookPitch: L.lookPitch, blink, smile: L.smile, away: pose.away }, dt);
    L.first = false;

    // Head → DOF focus, speech bubble anchor.
    rig.headWorld(state3d.head);
    frameState.avatarHead.copy(state3d.head);
    state3d.gaitPhase = ((phase % 1) + 1) % 1;
    state3d.walking = weights.Walk;
    state.camera.matrixWorld.extractBasis(camRight, camUp, camFwd);
    const o = C.bubbleOffset;
    anchor.copy(state3d.head).addScaledVector(camRight, o[0]).addScaledVector(camUp, o[1]).project(state.camera);
    frameState.bubbleScreen.set((anchor.x * 0.5 + 0.5) * state.size.width, (-anchor.y * 0.5 + 0.5) * state.size.height);
    const want = st.phase === "ready" && pose.bubble && frameState.light.bubbleAllowed && state3d.introT < 60;
    if (want !== st.bubble) st.setBubble(want);
  }, -2.5);

  return <group ref={group}>{rig && <primitive object={rig.object} />}</group>;
}
