"use client";

import { useProgress } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { lazy, Suspense, useEffect, useState } from "react";
import * as THREE from "three";
import AvatarSprite from "@/components/canvas/AvatarSprite";
import CameraRig from "@/components/canvas/CameraRig";
import CardRing from "@/components/canvas/CardRing";
import { CloudBank } from "@/components/canvas/Clouds";
import Leaves from "@/components/canvas/Leaves";
import PostFX from "@/components/canvas/PostFX";
import SceneDirector from "@/components/canvas/SceneDirector";
import OfficeScene from "@/components/scenes/OfficeScene";
import StreetScene from "@/components/scenes/StreetScene";
import { experience } from "@/data/experience";
import { loadAllAssets, type LoadedAssets } from "@/lib/assets";
import { cine } from "@/lib/config/cinematics";
import { useStore } from "@/lib/store";

const DebugCanvas = lazy(() => import("@/components/canvas/DebugCanvas"));

/** Uploads every texture and compiles shaders before the preloader may finish. */
function WarmUp({ assets }: { assets: LoadedAssets }) {
  const gl = useThree((st) => st.gl);
  const scene = useThree((st) => st.scene);
  const camera = useThree((st) => st.camera);
  useEffect(() => {
    const textures: THREE.Texture[] = [...assets.layers.values(), ...assets.cards, assets.leaves];
    Object.values(assets.avatar.frames).forEach((frames) => frames.forEach((f) => textures.push(f.texture)));
    new Set(textures).forEach((t) => gl.initTexture(t));
    const id = requestAnimationFrame(() => {
      gl.compile(scene, camera);
      useStore.getState().progressTask("gpu", 1);
    });
    return () => cancelAnimationFrame(id);
  }, [assets, gl, scene, camera]);
  return null;
}

function World({ assets, mobile }: { assets: LoadedAssets; mobile: boolean }) {
  return (
    <>
      <SceneDirector meta={assets.avatar.meta} items={experience.length} />
      <CameraRig />
      <StreetScene layers={assets.layers} mobile={mobile} />
      <OfficeScene layers={assets.layers} mobile={mobile} />
      <AvatarSprite lib={assets.avatar} />
      <CardRing cards={assets.cards} />
      <Leaves map={assets.leaves} mobile={mobile} />
      <CloudBank />
      <WarmUp assets={assets} />
      <PostFX mobile={mobile} />
    </>
  );
}

/** Fixed full-screen canvas behind the HTML. Client-only (imported with ssr:false). */
export default function Experience() {
  const mobile = useStore((st) => st.isMobile);
  const debug = useStore((st) => st.debug);
  const [assets, setAssets] = useState<LoadedAssets | null>(null);
  const [frameloop, setFrameloop] = useState<"always" | "never">("always");
  const { loaded, total } = useProgress();

  useEffect(() => {
    useStore.getState().setExternalProgress(total === 0 ? 1 : loaded / total);
  }, [loaded, total]);

  useEffect(() => {
    let alive = true;
    let owned: LoadedAssets | null = null;
    useStore.getState().addTask("gpu", 2);
    loadAllAssets(mobile).then((a) => {
      if (!alive) {
        a.dispose();
        return;
      }
      owned = a;
      setAssets(a);
    });
    return () => {
      alive = false;
      owned?.dispose();
    };
  }, [mobile]);

  // Pause rendering entirely while the tab is hidden.
  useEffect(() => {
    const onVis = () => setFrameloop(document.hidden ? "never" : "always");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const c = cine.camera;
  const perf = mobile ? cine.performance.dprMobile : cine.performance.dprDesktop;
  return (
    <div className="fixed inset-0 z-0" aria-hidden>
      <Canvas
        frameloop={frameloop}
        dpr={perf}
        flat
        gl={{ antialias: false, powerPreference: "high-performance", alpha: false, stencil: false }}
        camera={{ fov: c.fov, near: c.near, far: c.far, position: c.k0.pos }}
        onCreated={({ gl }) => {
          gl.setClearColor(cine.preloader.background);
          gl.toneMapping = THREE.NoToneMapping;
        }}
      >
        {assets && <World assets={assets} mobile={mobile} />}
        {debug && (
          <Suspense fallback={null}>
            <DebugCanvas />
          </Suspense>
        )}
      </Canvas>
    </div>
  );
}
