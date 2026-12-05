"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { easing } from "maath";
import { useMemo, useRef } from "react";
import { createNoise2D } from "simplex-noise";
import * as THREE from "three";
import { cine } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";
import { clamp, deg, lerp, rng, sineInOut } from "@/lib/math";
import { useStore } from "@/lib/store";
import { scrollRuntime } from "@/lib/timeline";

const k0Pos = new THREE.Vector3();
const k0Look = new THREE.Vector3();
const targetPos = new THREE.Vector3();
const targetLook = new THREE.Vector3();
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const toAvatar = new THREE.Vector3();
const offset = new THREE.Vector3();
const euler = new THREE.Euler(0, 0, 0, "YXZ");

/**
 * Scroll never sets the camera directly: the director gives TARGETS, which are damped here
 * (maath damp3 / damp), then small additive layers are applied: walk bob synced to foot
 * contacts, simplex handheld, pointer parallax, velocity FOV kick and doorway lens breathing.
 */
export default function CameraRig() {
  const camera = useThree((st) => st.camera) as THREE.PerspectiveCamera;
  const size = useThree((st) => st.size);
  const pos = useRef(new THREE.Vector3(...cine.camera.k0.pos));
  const look = useRef(new THREE.Vector3(...cine.camera.k0.look));
  const fov = useRef(cine.camera.k0.fov);
  const lateral = useRef(0);
  const pullBack = useRef(0);
  const lift = useRef(0);
  const noise = useMemo(() => createNoise2D(rng(1234)), []);

  useFrame((state, dtRaw) => {
    const shot = frameState.shot;
    if (!frameState.director) return;
    const dt = Math.min(dtRaw, 1 / 20);
    const c = cine.camera;
    const t = state.clock.elapsedTime;
    const phase = useStore.getState().phase;

    // Hero intro: blend K0 -> curve (K1) while the wave plays.
    const intro = phase === "ready" ? sineInOut(frameState.intro) : 0;
    k0Pos.set(...c.k0.pos);
    k0Look.set(...c.k0.look);
    targetPos.copy(k0Pos).lerp(shot.pos, intro);
    targetLook.copy(k0Look).lerp(shot.look, intro);
    let targetFov = lerp(c.k0.fov, shot.fov, intro);

    // Responsive framing: keep the avatar at the same normalised screen x as at the reference aspect.
    const aspect = size.width / Math.max(1, size.height);
    const pose = frameState.pose;
    let wantLateral = 0;
    let wantPull = 0;
    let wantLift = 0;
    if (pose && !pose.walking) {
      fwd.subVectors(targetLook, targetPos).normalize();
      right.crossVectors(fwd, up).normalize();
      toAvatar.subVectors(pose.position, targetPos);
      const depth = Math.max(0.5, toAvatar.dot(fwd));
      const lat = toAvatar.dot(right);
      const tanV = Math.tan(deg(targetFov) / 2);
      const ndcRef = lat / (depth * tanV * c.responsive.referenceAspect);
      if (aspect < 1) {
        wantLateral = lat;
        wantPull = depth * c.responsive.portraitPullBack;
        // Tilt down so the avatar sits above the bottom-anchored copy on tall screens.
        wantLift = depth * (1 + c.responsive.portraitPullBack) * tanV * 2 * c.responsive.portraitLift;
      } else {
        wantLateral = lat - ndcRef * depth * tanV * aspect;
      }
    }
    lateral.current = THREE.MathUtils.damp(lateral.current, wantLateral, 1 / c.responsive.damp, dt);
    pullBack.current = THREE.MathUtils.damp(pullBack.current, wantPull, 1 / c.responsive.damp, dt);
    lift.current = THREE.MathUtils.damp(lift.current, wantLift, 1 / c.responsive.damp, dt);
    fwd.subVectors(targetLook, targetPos).normalize();
    right.crossVectors(fwd, up).normalize();
    offset.copy(right).multiplyScalar(lateral.current).addScaledVector(fwd, -pullBack.current);
    targetPos.add(offset);
    targetLook.addScaledVector(right, lateral.current);
    targetLook.y -= lift.current;

    // Damped follow (or teleport after reload / reduced-motion jumps).
    if (scrollRuntime.teleport || frameState.reduced) {
      pos.current.copy(targetPos);
      look.current.copy(targetLook);
      fov.current = targetFov;
      scrollRuntime.teleport = false;
    } else {
      easing.damp3(pos.current, targetPos, cine.scroll.damp.position, dt);
      easing.damp3(look.current, targetLook, cine.scroll.damp.lookAt, dt);
      const f = { v: fov.current };
      easing.damp(f, "v", targetFov, cine.scroll.damp.fov, dt);
      fov.current = f.v;
    }

    // Additive layers.
    camera.position.copy(pos.current);
    let roll = 0;
    if (pose && pose.walkCycle !== null && pose.walking) {
      const cyc = pose.walkCycle;
      camera.position.y += -c.walkBob.amplitude * Math.cos(4 * Math.PI * cyc);
      roll += deg(c.walkBob.rollDeg) * Math.sin(2 * Math.PI * cyc);
    }
    const hf = c.handheld.frequency;
    camera.position.x += noise(t * hf, 1.3) * c.handheld.position;
    camera.position.y += noise(t * hf, 7.1) * c.handheld.position;
    const p = cine.pointer;
    fwd.subVectors(look.current, pos.current).normalize();
    right.crossVectors(fwd, up).normalize();
    camera.position.addScaledVector(right, frameState.pointerCam.x * p.cameraX);
    camera.position.y += frameState.pointerCam.y * p.cameraY;
    camera.lookAt(look.current);

    euler.setFromQuaternion(camera.quaternion);
    euler.y += -frameState.pointerCam.x * deg(p.yawDeg) + noise(t * hf, 11.7) * deg(c.handheld.rotationDeg);
    euler.x += frameState.pointerCam.y * deg(p.pitchDeg) + deg(shot.tiltDeg) + noise(t * hf, 19.3) * deg(c.handheld.rotationDeg);
    roll += noise(t * hf, 23.9) * deg(c.handheld.rotationDeg);
    euler.z = clamp(roll, -deg(c.maxRollDeg), deg(c.maxRollDeg));
    camera.quaternion.setFromEuler(euler);

    const dT = frameState.director.doorwayT(frameState.s);
    const breathing = dT > 0 && dT < 1 ? Math.sin(t * Math.PI * 2 * c.k3.breathingHz) * c.k3.breathingDeg * Math.sin(Math.PI * dT) : 0;
    targetFov = fov.current + Math.abs(frameState.velocity) * cine.scroll.velocity.fovKickDeg + breathing;
    if (Math.abs(camera.fov - targetFov) > 1e-4) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }
  }, -2);

  return null;
}
