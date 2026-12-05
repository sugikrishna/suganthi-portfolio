"use client";

import { Environment, Lightformer, Sky as PhysicalSky } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { fetchAssetIndex } from "@/lib/assets";
import { HDRI_URL, loadAlignedHdri } from "@/lib/three/pbr";
import { useStore } from "@/lib/store";
import { cine } from "@/lib/config/cinematics";
import { frameState } from "@/lib/frameState";
import { lerp } from "@/lib/math";
import { state3d } from "@/lib/three/state3d";
import { DESK } from "@/components/three/Office";

export const HDRI_PATH = HDRI_URL;

const sunDir = new THREE.Vector3();
const follow = new THREE.Vector3();
const lRight = new THREE.Vector3();
const lUp = new THREE.Vector3();
const WORLD_UP = new THREE.Vector3(0, 1, 0);

/** Sun position for the physical (Preetham) sky, far along the sun direction. */
function sunPosition(): [number, number, number] {
  const v = new THREE.Vector3(...cine.scene3d.light.sunDir).normalize().multiplyScalar(1000);
  return [v.x, v.y, v.z];
}

const SKY = { turbidity: 5.5, rayleigh: 1.4, mieCoefficient: 0.004, mieDirectionalG: 0.86 };

/** Physically based atmospheric sky (Rayleigh + Mie scattering), drawn at the far plane. */
export function RealSky() {
  return <PhysicalSky sunPosition={sunPosition()} {...SKY} />;
}

/**
 * Image-based lighting: /public/hdri/environment.hdr if present, otherwise a studio-built
 * environment from Lightformers that matches the sky (warm sun, cool sky, warm bounce).
 */
function Env() {
  const [hdri, setHdri] = useState<THREE.DataTexture | false | null>(null);
  useEffect(() => {
    let alive = true;
    let made: THREE.DataTexture | null = null;
    useStore.getState().addTask("hdri", 2);
    fetchAssetIndex()
      .then(async (i) => {
        if (!i.has(HDRI_PATH)) return false;
        made = await loadAlignedHdri(new THREE.Vector3(...cine.scene3d.light.sunDir).normalize());
        return made;
      })
      .catch((err) => {
        console.warn("HDRI failed to load; using the physical sky for lighting.", err);
        return false as const;
      })
      .then((t) => {
        useStore.getState().progressTask("hdri", 1);
        if (alive) setHdri(t);
        else made?.dispose();
      });
    return () => {
      alive = false;
      made?.dispose();
    };
  }, []);
  if (hdri === null) return null;
  // Photographed sky and surroundings (aligned to the sun, sun hotspot removed) light the scene;
  // the visible background stays the physical sky.
  if (hdri) return <Environment map={hdri} />;
  // No HDRI file: light the scene from the same physical sky it shows, plus warm ground bounce.
  return (
    <Environment resolution={256} frames={1}>
      <PhysicalSky sunPosition={sunPosition()} {...SKY} />
      <Lightformer form="rect" intensity={0.6} color="#B98C66" position={[0, -6, 0]} rotation-x={-Math.PI / 2} scale={[80, 80, 1]} />
      <Lightformer form="rect" intensity={0.35} color="#F2B45B" position={[30, 3, -10]} scale={[30, 8, 1]} target={[0, 2, -10]} />
    </Environment>
  );
}

/**
 * Sun (soft PCF shadows that follow the character), sky/ground fill, image-based light, fog and
 * the warm interior lights. Environment and fog intensities blend from outdoor to indoor as the
 * camera passes the doorway.
 */
export default function Lighting({ mobile }: { mobile: boolean }) {
  const scene = useThree((st) => st.scene);
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const indoor = useRef<THREE.Group>(null);
  const lamp = useRef<THREE.PointLight>(null);
  const L = cine.scene3d.light;
  const W = cine.scene3d.world;
  const fog = useMemo(() => new THREE.Fog(L.fogColor, L.fogNear, L.fogFar), [L.fogColor, L.fogNear, L.fogFar]);

  useEffect(() => {
    scene.fog = fog;
    return () => {
      scene.fog = null;
    };
  }, [scene, fog]);

  useEffect(() => {
    const l = sun.current;
    if (!l) return;
    scene.add(l.target);
    return () => {
      scene.remove(l.target);
    };
  }, [scene]);

  useFrame(() => {
    const k = state3d.shot.indoor;
    const Lc = cine.scene3d.light;
    scene.environmentIntensity = lerp(Lc.envIntensityOutdoor, Lc.envIntensityIndoor, k);
    const l = sun.current;
    if (l) {
      // Keep the shadow frustum centred between the character and the camera.
      follow.copy(state3d.pose.position).lerp(state3d.shot.look, 0.3);
      follow.y = 0;
      sunDir.set(...Lc.sunDir).normalize();
      // Snap to whole shadow-map texels in the light's own plane, so shadow edges on the
      // buildings stay still while the frustum follows (no crawling / shimmering).
      const texel = (2 * Lc.shadowExtent) / l.shadow.mapSize.x;
      lRight.crossVectors(WORLD_UP, sunDir).normalize();
      lUp.crossVectors(sunDir, lRight).normalize();
      const a = Math.round(follow.dot(lRight) / texel) * texel;
      const b = Math.round(follow.dot(lUp) / texel) * texel;
      const c = follow.dot(sunDir);
      follow.copy(lRight).multiplyScalar(a).addScaledVector(lUp, b).addScaledVector(sunDir, c);
      l.position.copy(follow).addScaledVector(sunDir, 30);
      l.target.position.copy(follow);
      l.target.updateMatrixWorld();
      l.intensity = Lc.sunIntensity * frameState.light.sunAmount ** 0.25;
      const cam = l.shadow.camera;
      const e = Lc.shadowExtent;
      if (cam.right !== e) {
        cam.left = -e;
        cam.right = e;
        cam.top = e;
        cam.bottom = -e;
        cam.updateProjectionMatrix();
      }
      l.shadow.radius = Lc.shadowRadius;
      l.shadow.bias = Lc.shadowBias;
      l.shadow.normalBias = Lc.shadowNormalBias;
    }
    if (hemi.current) hemi.current.intensity = Lc.hemiIntensity * lerp(1, 0.55, k);
    if (indoor.current) {
      // Interior lights only matter once the camera nears the door: cull them outside.
      const vis = state3d.shot.pos.x > W.facadeX - 4;
      indoor.current.visible = vis;
      indoor.current.children.forEach((c) => {
        if (c instanceof THREE.PointLight && c !== lamp.current) c.intensity = Lc.indoorIntensity * lerp(0.6, 1, k);
      });
      if (lamp.current) lamp.current.intensity = Lc.lampIntensity * lerp(0.4, 1, frameState.light.keyLight + k * 0.5);
    }
  });

  const shadowSize = mobile ? L.shadowMapMobile : L.shadowMapDesktop;
  const H = W.officeHeight;
  return (
    <>
      <RealSky />
      <Env />
      <directionalLight
        ref={sun}
        color={L.sunColor}
        intensity={L.sunIntensity}
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-near={1}
        shadow-camera-far={80}
      />
      <hemisphereLight ref={hemi} args={[L.hemiSky, L.hemiGround, L.hemiIntensity]} />
      <group ref={indoor}>
        <pointLight position={[DESK.x, H - 1.25, DESK.z]} color={L.indoorColor} intensity={L.indoorIntensity} distance={6} decay={2} />
        <pointLight position={[10.6, H - 1.25, -6.2]} color={L.indoorColor} intensity={L.indoorIntensity} distance={6} decay={2} />
        <pointLight position={[10.6, H - 1.25, -14.4]} color={L.indoorColor} intensity={L.indoorIntensity} distance={6} decay={2} />
        <pointLight ref={lamp} position={[DESK.x - 0.5, 1.12, DESK.z - 0.2]} color="#FFC07A" intensity={L.lampIntensity} distance={2.6} decay={2} />
      </group>
    </>
  );
}
