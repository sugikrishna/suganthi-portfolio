"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { cine } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";
import { clamp, damp, lerp, smoothstep } from "@/lib/math";
import { useStore } from "@/lib/store";
import { state3d } from "@/lib/three/state3d";
import { Story } from "@/lib/three/story";

/**
 * Runs right after the shared SceneDirector (which keeps the HTML text timing identical to the
 * 2D version): advances the intro clock, poses the character, picks the camera shot, exposure.
 */
export default function StoryDirector3D({ items }: { items: number }) {
  const configVersion = useStore((st) => st.configVersion);
  const size = useThree((st) => st.size);
  const story = useMemo(() => (configVersion >= 0 ? new Story(items) : null), [items, configVersion]);
  const started = useRef(false);
  const sinceReady = useRef(0);
  const inside = useRef(false);
  const dip = useRef(1);

  useEffect(() => {
    state3d.story = story;
    return () => {
      state3d.story = null;
    };
  }, [story]);

  useFrame((state, dtRaw) => {
    if (!story) return;
    const dt = Math.min(dtRaw, 1 / 20);
    const st = useStore.getState();
    const s = frameState.s;
    const I = cine.scene3d.intro;
    state3d.aspect = size.width / Math.max(1, size.height);

    if (st.phase === "ready") {
      if (!started.current) {
        started.current = true;
        // Restored mid-page or reduced motion: no intro walk.
        if (st.s > 1 || st.reducedMotion) state3d.introT = 1e3;
      }
      sinceReady.current += dt;
      state3d.introT += dt * (s > 1 ? I.skipSpeed : 1);
    }

    const pose = story.characterAt(s, state3d.introT, state3d.waveSeconds, state3d.pose);
    const seg = story.seg;
    const itemLen = cine.scroll.lengthsVh.experienceItem;
    state3d.activeF = s < seg.experience.start ? -1 : clamp((s - seg.experience.start) / itemLen - cine.phases.itemReveal, -1, items - 1);
    const shot = story.cameraAt(s, state3d.introT, pose, state3d.aspect, state3d.activeF, state3d.shot);

    // Exposure: fade in from the preloader, brighter indoors, a brief dip when crossing the doorway.
    const L = cine.scene3d.light;
    const isInside = state.camera.position.x > cine.scene3d.world.facadeX;
    if (isInside !== inside.current) {
      inside.current = isInside;
      dip.current = L.doorwayDip;
    }
    dip.current = damp(dip.current, 1, L.adaptSeconds * 0.35, dt);
    const fade = st.phase === "loading" ? 0 : state3d.introT >= 1e3 ? 1 : smoothstep(0, I.fadeInSeconds, sinceReady.current);
    frameState.exposure = lerp(L.exposureOutdoor, L.exposureIndoor, shot.indoor) * dip.current * lerp(0.3, 1, fade);
  }, -2.8);

  return null;
}
