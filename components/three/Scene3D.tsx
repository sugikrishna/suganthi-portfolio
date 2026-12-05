"use client";

import { useProgress } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import "@/lib/basePath";
import { CloudBank } from "@/components/canvas/Clouds";
import SceneDirector from "@/components/canvas/SceneDirector";
import Atmosphere from "@/components/three/Atmosphere";
import CameraRig3D from "@/components/three/CameraRig3D";
import Character from "@/components/three/Character";
import GlassPanels from "@/components/three/GlassPanels";
import Lighting from "@/components/three/Lighting";
import Office from "@/components/three/Office";
import Post3D from "@/components/three/Post3D";
import StoryDirector3D from "@/components/three/StoryDirector3D";
import Street from "@/components/three/Street";
import { experience } from "@/data/experience";
import { placeholderMeta } from "@/lib/avatarLibrary";
import { cine } from "@/lib/config/cinematics";
import { useStore } from "@/lib/store";

const Debug3D = lazy(() => import("@/components/three/Debug3D"));

/** Compiles every material (and uploads textures) before the preloader may finish. */
function WarmUp() {
  const gl = useThree((st) => st.gl);
  const scene = useThree((st) => st.scene);
  const camera = useThree((st) => st.camera);
  useEffect(() => {
    let id = 0;
    // Two frames in: the world has mounted and its materials exist.
    id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => {
        gl.compile(scene, camera);
        useStore.getState().progressTask("gpu", 1);
      });
    });
    return () => cancelAnimationFrame(id);
  }, [gl, scene, camera]);
  return null;
}

function World({ mobile }: { mobile: boolean }) {
  // The 2D director still runs: it times the HTML (hero text, hint, bubble, cloud exit) by scroll.
  const meta = useMemo(() => placeholderMeta(), []);
  return (
    <>
      <SceneDirector meta={meta} items={experience.length} />
      <StoryDirector3D items={experience.length} />
      <CameraRig3D />
      <Lighting mobile={mobile} />
      <Street mobile={mobile} />
      <Office />
      <Character />
      <GlassPanels mobile={mobile} />
      <Atmosphere mobile={mobile} />
      <CloudBank />
      <WarmUp />
      <Post3D mobile={mobile} />
    </>
  );
}

/** The 3D stage: fixed full-screen canvas behind the HTML (client-only, imported with ssr:false). */
export default function Scene3D() {
  const mobile = useStore((st) => st.isMobile);
  const debug = useStore((st) => st.debug);
  const [frameloop, setFrameloop] = useState<"always" | "never">("always");
  const { loaded, total } = useProgress();

  useEffect(() => {
    useStore.getState().addTask("gpu", 2);
  }, []);

  useEffect(() => {
    useStore.getState().setExternalProgress(total === 0 ? 1 : loaded / total);
  }, [loaded, total]);

  // Pause rendering entirely while the tab is hidden.
  useEffect(() => {
    const onVis = () => setFrameloop(document.hidden ? "never" : "always");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const K = cine.scene3d.camera;
  const dpr = mobile ? cine.scene3d.performance.dprMobile : cine.scene3d.performance.dprDesktop;
  return (
    <div className="fixed inset-0 z-0" aria-hidden>
      <Canvas
        frameloop={frameloop}
        dpr={dpr}
        flat
        shadows={{ type: THREE.PCFShadowMap }}
        gl={{ antialias: false, powerPreference: "high-performance", alpha: false, stencil: false }}
        camera={{ fov: K.introStart.fov, near: K.near, far: K.far, position: K.introStart.pos }}
        onCreated={(state) => {
          state.gl.setClearColor(cine.preloader.background);
          state.gl.toneMapping = THREE.NoToneMapping;
          if (process.env.NODE_ENV !== "production") (window as unknown as { __r3f?: unknown }).__r3f = state;
        }}
      >
        <World mobile={mobile} />
        {debug && (
          <Suspense fallback={null}>
            <Debug3D />
          </Suspense>
        )}
      </Canvas>
    </div>
  );
}
