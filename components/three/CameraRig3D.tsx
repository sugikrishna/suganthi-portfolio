"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { easing } from "maath";
import { useMemo, useRef } from "react";
import { createNoise2D } from "simplex-noise";
import * as THREE from "three";
import { cine } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";
import { deg, rng } from "@/lib/math";
import { state3d } from "@/lib/three/state3d";
import { scrollRuntime } from "@/lib/timeline";

const tPos = new THREE.Vector3();
const tLook = new THREE.Vector3();
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);

/**
 * Cinematic camera: the story gives a target shot on spline/follow paths; this damps toward it
 * (no hard cuts), then layers walk bob synced to the gait, handheld drift, pointer parallax and a
 * small FOV kick from scroll speed. Portrait screens pull back and tilt so the character fits.
 */
export default function CameraRig3D() {
  const camera = useThree((st) => st.camera) as THREE.PerspectiveCamera;
  const pos = useRef(new THREE.Vector3());
  const look = useRef(new THREE.Vector3());
  const fov = useRef(cine.scene3d.camera.fov);
  const first = useRef(true);
  const noise = useMemo(() => createNoise2D(rng(4321)), []);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 20);
    const K = cine.scene3d.camera;
    const shot = state3d.shot;
    const t = state.clock.elapsedTime;
    tPos.copy(shot.pos);
    tLook.copy(shot.look);
    if (state3d.aspect < 1) {
      const depth = tPos.distanceTo(tLook);
      fwd.subVectors(tLook, tPos).normalize();
      tPos.addScaledVector(fwd, -depth * K.portrait.pullBack);
      tLook.y -= depth * (1 + K.portrait.pullBack) * Math.tan(deg(shot.fov) / 2) * 2 * K.portrait.lift;
    }

    if (first.current || scrollRuntime.teleport || frameState.reduced) {
      pos.current.copy(tPos);
      look.current.copy(tLook);
      fov.current = shot.fov;
      first.current = false;
      scrollRuntime.teleport = false;
    } else {
      easing.damp3(pos.current, tPos, K.damp.position, dt);
      easing.damp3(look.current, tLook, K.damp.look, dt);
      const f = { v: fov.current };
      easing.damp(f, "v", shot.fov, K.damp.fov, dt);
      fov.current = f.v;
    }

    camera.position.copy(pos.current);
    // Walk bob (two dips per gait cycle) while the camera follows the walk.
    const bob = state3d.walking * (state3d.pose.away ? 1 : 0.35);
    camera.position.y -= K.walkBob * bob * Math.cos(4 * Math.PI * state3d.gaitPhase);
    // Handheld drift.
    const hf = K.handheld.frequency;
    camera.position.x += noise(t * hf, 1.3) * K.handheld.position;
    camera.position.y += noise(t * hf, 7.1) * K.handheld.position;
    // Pointer parallax.
    fwd.subVectors(look.current, pos.current).normalize();
    right.crossVectors(fwd, up).normalize();
    camera.position.addScaledVector(right, frameState.pointerCam.x * K.pointer.moveX);
    camera.position.y += frameState.pointerCam.y * K.pointer.moveY;
    camera.lookAt(look.current);
    camera.rotateZ(noise(t * hf, 23.9) * deg(K.handheld.rotationDeg) + Math.sin(2 * Math.PI * state3d.gaitPhase) * deg(0.25) * bob * (K.walkBob > 0 ? 1 : 0));

    // No scroll-speed FOV kick: it made the street "breathe" while scrolling.
    const target = fov.current;
    if (Math.abs(camera.fov - target) > 1e-4) {
      camera.fov = target;
      camera.updateProjectionMatrix();
    }
  }, -2);

  return null;
}
