"use client";

import { Bloom, ChromaticAberration, DepthOfField, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { useFrame } from "@react-three/fiber";
import { type ChromaticAberrationEffect, type DepthOfFieldEffect, ToneMappingMode } from "postprocessing";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useGrainEffects } from "@/components/canvas/Grain";
import { cine } from "@/lib/config/cinematics";
import { officeWorld } from "@/lib/director";
import { frameState } from "@/lib/frameState";

const windowPoint = new THREE.Vector3();

/** AgX tone mapping, bloom, vignette, grade + grain, chromatic aberration from scroll speed, DOF on the avatar. */
export default function PostFX({ mobile }: { mobile: boolean }) {
  const { grade, exposure } = useGrainEffects();
  const dof = useRef<DepthOfFieldEffect>(null);
  const ca = useRef<ChromaticAberrationEffect>(null);
  const focus = useMemo(() => new THREE.Vector3(0, 1.4, 0), []);
  const caOffset = useMemo(() => new THREE.Vector2(0, 0), []);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 20);
    const d = dof.current;
    if (d) {
      const director = frameState.director;
      const exiting = director ? frameState.s > director.seg.cloud.start : false;
      windowPoint.copy(officeWorld([0, 2, cine.world.windowWallZ]));
      const target = exiting ? windowPoint : frameState.avatarHead;
      const smooth = exiting ? cine.camera.dof.windowPullSeconds * 0.35 : cine.camera.dof.focusDamp;
      focus.x = THREE.MathUtils.damp(focus.x, target.x, 1 / smooth, dt);
      focus.y = THREE.MathUtils.damp(focus.y, target.y, 1 / smooth, dt);
      focus.z = THREE.MathUtils.damp(focus.z, target.z, 1 / smooth, dt);
      d.target = focus;
      d.bokehScale = frameState.bokeh;
    }
    const c = ca.current;
    if (c) {
      const v = Math.abs(frameState.velocity) * cine.scroll.velocity.chromaticMax;
      c.offset.set(v, v);
    }
  });

  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      {!mobile && <DepthOfField ref={dof} focusRange={cine.camera.dof.focusRange} bokehScale={cine.camera.dof.bokehOutdoor} resolutionScale={0.5} />}
      <Bloom luminanceThreshold={cine.post.bloomThreshold} intensity={cine.post.bloomIntensity} radius={cine.post.bloomRadius} mipmapBlur />
      <primitive object={exposure} />
      <ToneMapping mode={cine.post.toneMapping === "ACES" ? ToneMappingMode.ACES_FILMIC : ToneMappingMode.AGX} />
      <primitive object={grade} />
      <ChromaticAberration ref={ca} offset={caOffset} radialModulation modulationOffset={0.35} />
      <Vignette darkness={cine.post.vignette} offset={0.3} />
    </EffectComposer>
  );
}
