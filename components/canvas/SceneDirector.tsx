"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { cine } from "@/lib/config/cinematics";
import { activeItemAt, Director, restPoints, getSegments } from "@/lib/director";
import { frameState } from "@/lib/frameState";
import { clamp, damp, deg, smoothstep } from "@/lib/math";
import type { ClipMetaMap } from "@/lib/director";
import { useStore } from "@/lib/store";
import { scrollRuntime } from "@/lib/timeline";
import { shared } from "@/lib/uniforms";

const tmpColor = new THREE.Color();
const keyA = new THREE.Color();
const keyB = new THREE.Color();
const sunOut = new THREE.Color();
const ambOut = new THREE.Color();
const ambIn = new THREE.Color();
const sunDir = new THREE.Vector3();
const projected = new THREE.Vector3();
const camRight = new THREE.Vector3();
const camUp = new THREE.Vector3();

/** In reduced-motion mode the shot jumps between rest points (with a crossfade) instead of flying. */
function quantise(s: number, items: number): number {
  const seg = getSegments(items);
  const pts = [0, seg.walk.start + (seg.walk.end - seg.walk.start) * 0.6, ...restPoints(seg).slice(1).map((r) => r.s), seg.total];
  let best = pts[0];
  for (const p of pts) if (s >= p - 1) best = p;
  return best;
}

export default function SceneDirector({ meta, items }: { meta: ClipMetaMap; items: number }) {
  const configVersion = useStore((st) => st.configVersion);
  const camera = useThree((st) => st.camera);
  const director = useMemo(() => {
    // Rebuilt when the debug panel changes cinematics values.
    return configVersion >= 0 ? new Director(items, meta) : null;
  }, [items, meta, configVersion]);

  useEffect(() => {
    frameState.director = director;
    return () => {
      frameState.director = null;
    };
  }, [director]);

  useFrame((state, dtRaw) => {
    if (!director) return;
    const dt = Math.min(dtRaw, 1 / 20);
    const st = useStore.getState();
    shared.uTime.value = state.clock.elapsedTime;

    // Scroll velocity, clamped and damped (returns to rest within ~0.6 s).
    const lenis = scrollRuntime.lenis;
    const raw = lenis ? clamp(lenis.velocity / cine.scroll.velocity.pxPerFrameAtOne, -cine.scroll.velocity.clamp, cine.scroll.velocity.clamp) : 0;
    frameState.velocity = damp(frameState.velocity, raw, cine.scroll.velocity.damp * 0.5, dt);

    frameState.reduced = st.reducedMotion;
    frameState.s = st.reducedMotion ? quantise(st.s, items) : st.s;
    const s = frameState.s;
    frameState.pose = director.avatarAt(s);
    director.cameraAt(s, frameState.shot);
    frameState.light = director.lightAt(s);
    const ai = activeItemAt(director.seg, st.s);
    if (ai !== st.activeItem) st.setActiveItem(ai);

    // Intro push-in K0 -> K1 during the wave (time based, starts when the hero is revealed).
    if (st.phase === "ready") {
      const since = (performance.now() - st.readyAt) / 1000;
      frameState.intro = st.s > 1 && frameState.intro === 0 ? 1 : Math.max(frameState.intro, clamp(since / cine.camera.introSeconds));
    }

    // Pointer: damped separately for camera and layers; drops to 50% during fast scroll.
    const p = cine.pointer;
    const fast = Math.abs(frameState.velocity) > p.fastScrollThreshold;
    frameState.pointerInfluence = damp(frameState.pointerInfluence, fast ? p.fastScrollInfluence : 1, fast ? 0.1 : p.restoreSeconds * 0.4, dt);
    const px = st.pointer.x * frameState.pointerInfluence;
    const py = st.pointer.y * frameState.pointerInfluence;
    frameState.pointerCam.set(damp(frameState.pointerCam.x, px, p.dampCamera, dt), damp(frameState.pointerCam.y, py, p.dampCamera, dt));
    frameState.pointerLayer.set(damp(frameState.pointerLayer.x, px, p.dampLayers, dt), damp(frameState.pointerLayer.y, py, p.dampLayers, dt));
    shared.uPointerLayer.value.copy(frameState.pointerLayer).multiplyScalar(p.layerAmplitude);

    // Time-of-day lighting.
    const L = cine.light;
    const indoor = frameState.shot.indoor;
    shared.uIndoor.value = indoor;
    keyA.set(L.office.key);
    keyB.set(L.office.keyEnd);
    tmpColor.copy(keyA).lerp(keyB, frameState.light.experienceT);
    shared.uKeyColor.value.copy(tmpColor);
    shared.uKeyLight.value = frameState.light.keyLight;
    sunOut.set(L.sun);
    shared.uSunColor.value.copy(sunOut).lerp(tmpColor, indoor);
    ambOut.set(L.ambient);
    ambIn.set(L.office.ambient);
    shared.uAmbient.value.copy(ambOut).lerp(ambIn, indoor);
    shared.uSkyColor.value.set(L.skyFill);

    // Sun direction: back-right at the configured elevation; projected to screen for rims.
    const el = deg(L.sunElevationDeg + indoor * 14);
    const az = deg(L.sunAzimuthDeg - frameState.light.experienceT * L.office.shaftRotateDeg);
    sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    shared.uSunDir.value.copy(sunDir);
    camera.matrixWorld.extractBasis(camRight, camUp, projected);
    const rx = sunDir.dot(camRight) + st.pointer.x * p.rimShift;
    const ry = sunDir.dot(camUp) + st.pointer.y * p.rimShift;
    shared.uRimDir.value.set(rx, ry).normalize();

    // Office reveal by camera distance to the facade; exposure dip when crossing the doorway.
    const dist = camera.position.z - cine.world.facadeZ;
    shared.uOfficeReveal.value = 1 - smoothstep(cine.phases.officeReveal[1], cine.phases.officeReveal[0], dist);
    const inside = dist < 0;
    if (inside !== frameState.cameraInside) {
      frameState.cameraInside = inside;
      frameState.exposure = L.doorway.exposureDip;
    }
    frameState.exposure = damp(frameState.exposure, 1, L.doorway.adaptSeconds * 0.35, dt);

    // Avatar head for DOF focus and the speech bubble.
    const pose = frameState.pose;
    frameState.avatarHead.copy(pose.position).add(projected.set(0, 1.45, 0));
    frameState.bokeh = damp(frameState.bokeh, cine.camera.dof.bokehOutdoor + (cine.camera.dof.bokehIndoor - cine.camera.dof.bokehOutdoor) * indoor, 0.5, dt);
  }, -3);

  return null;
}
