"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrameSequence, type FrameSel } from "@/hooks/useFrameSequence";
import type { AvatarLibrary } from "@/lib/avatarLibrary";
import { cine } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";
import { clamp, deg } from "@/lib/math";
import { avatarFragment, avatarVertex, shadowFragment, shadowVertex } from "@/lib/shaders";
import { useStore } from "@/lib/store";
import { shared } from "@/lib/uniforms";

const SHADOW_MAX = 4;
const outdoorWrap = new THREE.Color("#EAD7BC");
const indoorWrap = new THREE.Color("#E2CFB2");
const grey = new THREE.Color(0.62, 0.6, 0.66);
const tmp = new THREE.Color();
const tmp2 = new THREE.Color();
const white = new THREE.Color(1, 1, 1);
const headWorld = new THREE.Vector3();

/**
 * The avatar: a feet-pivoted plane exactly 1.75 m tall, colour-matched to the scene
 * (ambient multiply, sun rim from alpha edges, light wrap, grain) with a contact shadow
 * stretched away from the sun. Clip, frame and world position come from the director.
 */
export default function AvatarSprite({ lib }: { lib: AvatarLibrary }) {
  const root = useRef<THREE.Group>(null);
  const sprite = useRef<THREE.Mesh>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const bubbleAnchor = useRef<THREE.Group>(null);
  const seq = useFrameSequence(lib);
  const debug = useStore((st) => st.debug);
  const lastDebug = useRef(0);
  const lastSel = useRef<{ a: FrameSel; b: FrameSel } | null>(null);

  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(lib.planeWidth, lib.planeHeight);
    const ax = -lib.planeWidth / 2 + lib.anchor[0] * lib.planeWidth;
    const ay = lib.planeHeight / 2 - lib.anchor[1] * lib.planeHeight;
    g.translate(-ax, -ay, 0);
    return g;
  }, [lib]);

  const material = useMemo(() => {
    const first = lib.frames.wave_front[0];
    return new THREE.ShaderMaterial({
      vertexShader: avatarVertex,
      fragmentShader: avatarFragment,
      transparent: true,
      depthWrite: true,
      uniforms: {
        uMapA: { value: first.texture },
        uMapB: { value: first.texture },
        uRectA: { value: first.rect.clone() },
        uRectB: { value: first.rect.clone() },
        uFlipA: { value: 0 },
        uFlipB: { value: 0 },
        uMix: { value: 0 },
        uAnchorX: { value: lib.anchor[0] },
        uTexel: { value: new THREE.Vector2(...lib.texelSize) },
        uRimColor: { value: new THREE.Color(cine.light.rim.color) },
        uRimIntensity: { value: cine.light.rim.intensity },
        uRimWidth: { value: cine.light.rim.widthPx },
        uAmbient: { value: new THREE.Color(1, 1, 1) },
        uWrapColor: { value: outdoorWrap.clone() },
        uWrap: { value: 0.35 },
        uHazeColor: { value: new THREE.Color(cine.light.skyFill) },
        uHaze: { value: 0 },
        uOpacity: { value: 1 },
        uParallax: { value: cine.pointer.layerFactors.avatar },
        uTime: shared.uTime,
        uGrain: shared.uGrain,
        uRimDir: shared.uRimDir,
        uPointerLayer: shared.uPointerLayer,
      },
    });
  }, [lib]);

  const shadowGeo = useMemo(() => {
    const w = cine.light.shadow.width;
    const g = new THREE.PlaneGeometry(SHADOW_MAX + w / 2, w, 1, 1);
    g.translate((SHADOW_MAX - w / 2) / 2, 0, 0);
    return g;
  }, []);
  const shadowMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: shadowVertex,
        fragmentShader: shadowFragment,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uOpacity: { value: cine.light.shadow.opacity },
          uOcclusion: { value: cine.light.shadow.occlusion },
          uLength: { value: 1.5 },
          uWidth: { value: cine.light.shadow.width },
        },
      }),
    [],
  );

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
    },
    [geometry, material, shadowGeo, shadowMat],
  );

  useFrame((state) => {
    const pose = frameState.pose;
    const g = root.current;
    const m = sprite.current;
    if (!pose || !g || !m) return;
    const st = useStore.getState();
    const now = state.clock.elapsedTime;
    const ready = st.phase === "ready";
    if (ready) seq.startWave(now, st.s > 1 || st.reducedMotion);

    // Position and cylindrical billboard (always upright, feet on the ground plane).
    g.position.copy(pose.position);
    const cam = state.camera.position;
    m.rotation.y = Math.atan2(cam.x - pose.position.x, cam.z - pose.position.z);

    const blend = seq.resolve(pose, now, ready, frameState.pointerCam.x, now);
    const fa = lib.frames[blend.a.clip][blend.a.frame];
    const fb = lib.frames[blend.b.clip][blend.b.frame];
    const u = material.uniforms;
    u.uMapA.value = fa.texture;
    u.uMapB.value = fb.texture;
    u.uRectA.value.copy(fa.rect);
    u.uRectB.value.copy(fb.rect);
    u.uFlipA.value = blend.a.flip ? 1 : 0;
    u.uFlipB.value = blend.b.flip ? 1 : 0;
    u.uMix.value = blend.mix;
    lastSel.current = { a: blend.a, b: blend.b };

    // Colour match to the scene.
    const indoor = frameState.shot.indoor;
    tmp.copy(shared.uKeyColor.value).multiplyScalar(1.05);
    tmp2.copy(grey).lerp(tmp, frameState.light.keyLight);
    u.uAmbient.value.copy(shared.uAmbient.value).lerp(white, 0.45).lerp(tmp2, indoor);
    u.uWrapColor.value.copy(outdoorWrap).lerp(indoorWrap, indoor);
    u.uRimIntensity.value = cine.light.rim.intensity * (0.6 + 0.4 * frameState.light.sunAmount + 0.4 * frameState.light.keyLight * indoor);
    m.renderOrder = indoor > 0.5 ? 25 : 7;

    // Contact shadow: away from the sun (toward camera-left), length from sun elevation, follows every step.
    const sun = shared.uSunDir.value;
    const s = shadow.current;
    if (s) {
      const el = Math.max(deg(4), Math.asin(clamp(sun.y, -1, 1)));
      const len = clamp((cine.light.shadow.lengthAtTenDeg * Math.tan(deg(10))) / Math.tan(el), 0.3, SHADOW_MAX);
      shadowMat.uniforms.uLength.value = len;
      s.rotation.set(-Math.PI / 2, 0, Math.atan2(sun.z, -sun.x));
    }

    // Project the bubble anchor (beside the head) to screen for the HTML speech bubble.
    if (bubbleAnchor.current) {
      bubbleAnchor.current.getWorldPosition(headWorld).project(state.camera);
      frameState.bubbleScreen.set((headWorld.x * 0.5 + 0.5) * state.size.width, (-headWorld.y * 0.5 + 0.5) * state.size.height);
    }

    // Speech bubble at the top of the wave.
    const ws = seq.waveStartedAt();
    const w = lib.meta.wave_front;
    const atTop = ws !== null && now - ws >= cine.avatar.waveBubbleFraction * (w.frameCount / w.fps) && now - ws < 60;
    const want = ready && frameState.light.bubbleAllowed && atTop && pose.timeMode === "hero";
    if (want !== st.bubble) st.setBubble(want);

    if (debug && now - lastDebug.current > 0.1) {
      lastDebug.current = now;
      const meta = lib.meta[blend.a.clip];
      st.setAvatarDebug({
        clip: blend.a.clip,
        frame: blend.a.frame,
        frameCount: meta.frameCount,
        blendClip: blend.b.clip,
        blend: blend.mix,
        contacts: meta.contacts,
        anchor: lib.anchorPx,
        source: lib.source,
      });
    }
  });

  return (
    <group ref={root}>
      <mesh ref={sprite} geometry={geometry} material={material} renderOrder={7} frustumCulled={false} />
      <mesh ref={shadow} geometry={shadowGeo} material={shadowMat} position={[0, 0.02, 0]} renderOrder={6} />
      {debug && (
        <mesh position={[0, 0.03, 0]} renderOrder={300}>
          <sphereGeometry args={[0.04, 12, 12]} />
          <meshBasicMaterial color="#ff2244" depthTest={false} />
        </mesh>
      )}
      <group ref={bubbleAnchor} position={cine.avatar.headBubbleOffset} />
    </group>
  );
}
