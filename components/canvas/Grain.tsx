"use client";

import { BlendFunction, Effect } from "postprocessing";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { cine } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";

const gradeGrainShader = /* glsl */ `
uniform float uGrain;
uniform float uTime;
uniform float uWarm;
uniform float uTeal;
uniform float uPaper;
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h12(i), h12(i+vec2(1,0)), u.x), mix(h12(i+vec2(0,1)), h12(i+vec2(1,1)), u.x), u.y); }
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
  vec3 c = inputColor.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c += uWarm * vec3(1.0, 0.55, 0.15) * smoothstep(0.45, 1.0, l);
  c += uTeal * vec3(0.05, 0.42, 0.45) * (1.0 - smoothstep(0.0, 0.35, l));
  vec2 px = uv * resolution;
  float paper = 0.6 * vn(px * 0.35) + 0.4 * vn(px * 0.08 + 9.0);
  c *= mix(1.0, 0.975 + 0.05 * paper, uPaper);
  float g = h12(px + fract(uTime * 13.0) * 271.0) - 0.5;
  c += g * uGrain * 2.0;
  outputColor = vec4(c, inputColor.a);
}
`;

/** Warm-highlight / teal-shadow grade + paper texture + animated film grain (~4%). */
export class GradeGrainEffect extends Effect {
  private readonly grainScale: number;

  /** paper: painted-paper texture amount (0 for the photoreal 3D look); grainScale scales film grain. */
  constructor(paper = 1, grainScale = 1) {
    super("GradeGrainEffect", gradeGrainShader, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ["uGrain", new THREE.Uniform(cine.post.grain)],
        ["uTime", new THREE.Uniform(0)],
        ["uWarm", new THREE.Uniform(cine.post.warmHighlights)],
        ["uTeal", new THREE.Uniform(cine.post.tealShadows)],
        ["uPaper", new THREE.Uniform(paper)],
      ]),
    });
    this.grainScale = grainScale;
  }

  update(_renderer: THREE.WebGLRenderer, _input: THREE.WebGLRenderTarget, deltaTime?: number): void {
    const u = this.uniforms;
    (u.get("uTime") as THREE.Uniform<number>).value += deltaTime ?? 0;
    (u.get("uGrain") as THREE.Uniform<number>).value = cine.post.grain * this.grainScale;
    (u.get("uWarm") as THREE.Uniform<number>).value = cine.post.warmHighlights;
    (u.get("uTeal") as THREE.Uniform<number>).value = cine.post.tealShadows;
  }
}

const exposureShader = /* glsl */ `
uniform float uExposure;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
  outputColor = vec4(inputColor.rgb * uExposure, inputColor.a);
}
`;

/** Scene exposure (doorway adaptation), applied before tone mapping. */
export class ExposureEffect extends Effect {
  constructor() {
    super("ExposureEffect", exposureShader, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([["uExposure", new THREE.Uniform(1)]]),
    });
  }

  update(): void {
    (this.uniforms.get("uExposure") as THREE.Uniform<number>).value = frameState.exposure * cine.post.exposure;
  }
}

export function useGrainEffects(opts: { paper?: number; grainScale?: number } = {}): { grade: GradeGrainEffect; exposure: ExposureEffect } {
  const { paper = 1, grainScale = 1 } = opts;
  const effects = useMemo(() => ({ grade: new GradeGrainEffect(paper, grainScale), exposure: new ExposureEffect() }), [paper, grainScale]);
  useEffect(
    () => () => {
      effects.grade.dispose();
      effects.exposure.dispose();
    },
    [effects],
  );
  return effects;
}
