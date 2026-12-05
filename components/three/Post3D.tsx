"use client";

import { Bloom, DepthOfField, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { useFrame } from "@react-three/fiber";
import { type DepthOfFieldEffect, ToneMappingMode } from "postprocessing";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useGrainEffects } from "@/components/canvas/Grain";
import { cine } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";
import { state3d } from "@/lib/three/state3d";

const target = new THREE.Vector3();

/**
 * Film look for the 3D scene. Desktop: ambient occlusion (N8AO), depth of field focused on the
 * character's face (then on the panel being read), bloom, doorway exposure, AgX tone mapping, the
 * site's warm/teal grade and a light vignette. No grain or chromatic aberration, for clarity.
 * Mobile keeps bloom, exposure, tone mapping, grade and vignette only.
 */
export default function Post3D({ mobile }: { mobile: boolean }) {
  // Clean, sharp image: no paper texture and no film grain (the grade only).
  const { grade, exposure } = useGrainEffects({ paper: 0, grainScale: 0 });
  const dof = useRef<DepthOfFieldEffect>(null);
  const ao = useRef<{ configuration: { intensity: number } }>(null);
  const focus = useMemo(() => new THREE.Vector3(1.6, 1.55, -3.2), []);
  const P = cine.scene3d.post;

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 20);
    const d = dof.current;
    if (d) {
      target.copy(frameState.avatarHead).lerp(state3d.panelFocus, state3d.panelFocusAmount);
      // Cloud exit: pull focus out to the far distance.
      const c = frameState.light.cloud;
      if (c > 0) target.lerp(state3d.shot.pos, -6 * c);
      const k = 1 - Math.exp(-dt / 0.12);
      focus.lerp(target, k);
      d.target = focus;
      // While a glass panel is being read, nearly everything stays sharp: text must not blur.
      d.bokehScale = cine.scene3d.post.bokehScale * (1 - 0.85 * state3d.panelFocusAmount);
    }
    // AO reads the depth of the furniture behind a floating card and darkens the card with it:
    // fade AO out while a card is being read.
    if (ao.current) ao.current.configuration.intensity = P.aoIntensity * (1 - state3d.panelFocusAmount);
  });

  if (mobile) {
    return (
      <EffectComposer multisampling={0} enableNormalPass={false}>
        <SMAA />
        <Bloom luminanceThreshold={P.bloomThreshold} intensity={P.bloomIntensity} radius={0.6} mipmapBlur />
        <primitive object={exposure} />
        <ToneMapping mode={ToneMappingMode.AGX} />
        <primitive object={grade} />
        <Vignette darkness={P.vignette} offset={0.3} />
      </EffectComposer>
    );
  }

  return (
    // 4× MSAA: clean geometric edges are a large part of reading as "real".
    <EffectComposer multisampling={4} enableNormalPass={false}>
      <N8AO ref={ao as never} aoRadius={P.aoRadius} intensity={P.aoIntensity} distanceFalloff={1} quality="medium" halfRes />
      <DepthOfField ref={dof} focusRange={P.focusRange} bokehScale={P.bokehScale} resolutionScale={0.5} />
      <Bloom luminanceThreshold={P.bloomThreshold} intensity={P.bloomIntensity} radius={0.6} mipmapBlur />
      <primitive object={exposure} />
      <ToneMapping mode={ToneMappingMode.AGX} />
      <primitive object={grade} />
      <Vignette darkness={P.vignette} offset={0.3} />
    </EffectComposer>
  );
}
