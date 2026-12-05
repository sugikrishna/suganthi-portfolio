"use client";

import * as THREE from "three";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { cine } from "@/lib/config/cinematics";
import { clamp } from "@/lib/math";
import type { Rig, RigInput } from "@/lib/three/rig";

type ClipKey = "Idle" | "Walk" | "WalkAway" | "Wave" | "Sit" | "Type";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

/** Finds a clip by exact name first, then by a looser match (see MODEL-SPEC.md for the names). */
function findClip(clips: THREE.AnimationClip[], key: ClipKey): THREE.AnimationClip | null {
  const exact = clips.find((c) => norm(c.name) === norm(key));
  if (exact) return exact;
  const loose: Record<ClipKey, (n: string) => boolean> = {
    Idle: (n) => n.includes("idle") || n.includes("breath"),
    Walk: (n) => n.includes("walk") && !n.includes("away"),
    WalkAway: (n) => n.includes("walkaway"),
    Wave: (n) => n.includes("wav"),
    Sit: (n) => n.includes("sit") && !n.includes("typ"),
    Type: (n) => n.includes("typ"),
  };
  return clips.find((c) => loose[key](norm(c.name))) ?? null;
}

/** Removes horizontal root motion so the scene alone moves the character (no foot sliding). */
function stripRootMotion(clip: THREE.AnimationClip): THREE.AnimationClip {
  const c = clip.clone();
  for (const track of c.tracks) {
    if (!track.name.endsWith(".position") || !/hips|root|pelvis/i.test(track.name)) continue;
    const v = track.values;
    const x0 = v[0];
    const z0 = v[2];
    for (let i = 0; i < v.length; i += 3) {
      v[i] = x0;
      v[i + 2] = z0;
    }
  }
  return c;
}

export async function loadGlbRig(url: string, onProgress: (p: number) => void): Promise<Rig> {
  const draco = new DRACOLoader();
  draco.setDecoderPath("/draco/");
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url, (e) => {
    if (e.total > 0) onProgress(e.loaded / e.total);
  });
  draco.dispose();

  const model = gltf.scene;
  const holder = new THREE.Group();
  holder.name = "AvatarGLB";
  const yawFix = new THREE.Group();
  yawFix.rotation.y = (cine.scene3d.character.glbYawOffsetDeg * Math.PI) / 180;
  holder.add(yawFix);
  yawFix.add(model);

  // Normalise scale (cm exports, odd units) and put the feet on y = 0.
  model.updateMatrixWorld(true);
  const box = new THREE.Box3();
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) (m as THREE.SkinnedMesh).computeBoundingBox();
    else m.geometry.computeBoundingBox();
    const b = ((m as THREE.SkinnedMesh).isSkinnedMesh ? (m as THREE.SkinnedMesh).boundingBox : m.geometry.boundingBox)?.clone();
    if (b) box.union(b.applyMatrix4(m.matrixWorld));
  });
  const height = box.max.y - box.min.y;
  const target = cine.scene3d.character.heightMeters;
  const scale = height > 0 && (height < 1.3 || height > 2.2) ? target / height : 1;
  model.scale.multiplyScalar(scale);
  model.position.y -= box.min.y * scale;

  // Materials: shadows, sRGB, gentle env response. Skinned meshes are never frustum-culled.
  const disposables = new Set<{ dispose: () => void }>();
  const morphs: { mesh: THREE.Mesh; blink: number[]; smile: number[] }[] = [];
  let head: THREE.Object3D | null = null;
  const eyes: THREE.Object3D[] = [];
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone) {
      const n = o.name;
      if (!head && /head$/i.test(n) && !/top|end/i.test(n)) head = o;
      if (/(left|right)?eye(_?[lr])?$/i.test(n) || /eye_?(l|r|left|right)$/i.test(n)) eyes.push(o);
    }
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) m.frustumCulled = false;
    disposables.add(m.geometry);
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      disposables.add(mat);
      const std = mat as THREE.MeshStandardMaterial;
      if (std.isMeshStandardMaterial) {
        std.envMapIntensity = 1;
        for (const t of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap, std.aoMap, std.emissiveMap]) if (t) disposables.add(t);
      }
    }
    const dict = m.morphTargetDictionary;
    if (dict) {
      const keys = Object.keys(dict);
      morphs.push({
        mesh: m,
        blink: keys.filter((k) => /blink/i.test(k)).map((k) => dict[k]),
        smile: keys.filter((k) => /smile/i.test(k)).map((k) => dict[k]),
      });
    }
  });

  const mixer = new THREE.AnimationMixer(model);
  const clips: Partial<Record<ClipKey, THREE.AnimationClip>> = {};
  for (const key of ["Idle", "Walk", "WalkAway", "Wave", "Sit", "Type"] as ClipKey[]) {
    const c = findClip(gltf.animations, key);
    if (c) clips[key] = key === "Walk" || key === "WalkAway" ? stripRootMotion(c) : c;
  }
  if (!clips.Idle && gltf.animations[0]) clips.Idle = gltf.animations[0];
  const actions: Partial<Record<ClipKey, THREE.AnimationAction>> = {};
  for (const [key, clip] of Object.entries(clips) as [ClipKey, THREE.AnimationClip][]) {
    const a = mixer.clipAction(clip);
    a.enabled = true;
    a.setEffectiveWeight(0);
    if (key === "Wave" || key === "Sit") {
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
    }
    if (key !== "Idle" && key !== "Type") a.timeScale = 0;
    a.play();
    actions[key] = a;
  }

  const rootQ = new THREE.Quaternion();
  const parentQ = new THREE.Quaternion();
  const delta = new THREE.Quaternion();
  const look = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, "YXZ");
  const weights: Record<ClipKey, number> = { Idle: 0, Walk: 0, WalkAway: 0, Wave: 0, Sit: 0, Type: 0 };

  /** Rotates a bone by a rotation given in the character's own frame (yaw about up, pitch about right). */
  function turnBone(bone: THREE.Object3D, yaw: number, pitch: number): void {
    if (!bone.parent) return;
    holder.getWorldQuaternion(rootQ);
    euler.set(-pitch, yaw, 0);
    look.setFromEuler(euler);
    delta.copy(rootQ).multiply(look).multiply(rootQ.invert());
    bone.parent.getWorldQuaternion(parentQ);
    const inv = parentQ.clone().invert();
    bone.quaternion.premultiply(inv.multiply(delta).multiply(parentQ));
  }

  const waveClip = clips.Wave;
  return {
    object: holder,
    source: "glb",
    waveSeconds: waveClip ? waveClip.duration : cine.scene3d.intro.waveSeconds,
    get cycleMeters() {
      return cine.scene3d.character.walkCycleMeters;
    },
    headWorld(out) {
      if (head) return (head as THREE.Object3D).getWorldPosition(out);
      return holder.getWorldPosition(out).add(new THREE.Vector3(0, target * 0.93, 0));
    },
    update(input: RigInput, dt: number) {
      const w = input.weights;
      for (const k of Object.keys(weights) as ClipKey[]) weights[k] = 0;
      weights.Idle += w.Idle;
      weights[input.away && actions.WalkAway ? "WalkAway" : "Walk"] += w.Walk;
      weights.Wave += w.Wave;
      weights.Sit += w.Sit;
      weights.Type += w.Type;
      // Fallbacks for missing clips.
      if (!actions.Type) {
        weights.Sit += weights.Type;
        weights.Type = 0;
      }
      for (const k of ["Walk", "WalkAway", "Wave", "Sit"] as ClipKey[]) {
        if (!actions[k]) {
          weights.Idle += weights[k];
          weights[k] = 0;
        }
      }
      for (const [k, a] of Object.entries(actions) as [ClipKey, THREE.AnimationAction][]) {
        a.setEffectiveWeight(weights[k]);
        const d = a.getClip().duration;
        if (k === "Walk" || k === "WalkAway") a.time = (((input.gaitPhase % 1) + 1) % 1) * d;
        else if (k === "Wave") a.time = clamp(input.waveT, 0, d - 1e-3);
        else if (k === "Sit") a.time = clamp(w.Type > 0 && !actions.Type ? 1 : input.sit, 0, 1) * (d - 1e-3);
      }
      mixer.update(dt);
      model.updateMatrixWorld(true);
      const share = cine.scene3d.character.headShare;
      if (head) turnBone(head, input.lookYaw * (eyes.length ? share : 1), input.lookPitch * (eyes.length ? share : 1));
      for (const e of eyes) turnBone(e, input.lookYaw * (1 - share), input.lookPitch * (1 - share));
      for (const m of morphs) {
        const inf = m.mesh.morphTargetInfluences;
        if (!inf) continue;
        for (const i of m.blink) inf[i] = input.blink;
        for (const i of m.smile) inf[i] = input.smile;
      }
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      disposables.forEach((d) => d.dispose());
    },
  };
}
