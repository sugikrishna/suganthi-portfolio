"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { experience, experienceYears, type ExperienceItem } from "@/data/experience";
import { cine } from "@/lib/config/cinematics";
import { local } from "@/lib/director";
import { frameState } from "@/lib/frameState";
import { clamp, damp, smoothstep } from "@/lib/math";
import { useStore } from "@/lib/store";
import { roundedPlate } from "@/lib/three/geometry";
import { state3d } from "@/lib/three/state3d";
import { panelLayout } from "@/lib/three/story";

const INK = "#14130F";
const PAPER = "#EFE9DC";
const ORANGE = "#D9662A";
const HEADER_SIZE: [number, number] = [1.3, 0.42];

interface Fonts {
  display: string;
  body: string;
}

/** The next/font sans families behind the CSS variables, so the panels use the site's own type. */
async function loadFonts(): Promise<Fonts> {
  const css = getComputedStyle(document.body);
  const display = css.getPropertyValue("--font-sans-display").trim() || "system-ui, sans-serif";
  const body = css.getPropertyValue("--font-sans-body").trim() || "system-ui, sans-serif";
  try {
    await Promise.all([
      document.fonts.load(`800 64px ${display}`),
      document.fonts.load(`700 64px ${display}`),
      document.fonts.load(`500 24px ${body}`),
      document.fonts.load(`600 24px ${body}`),
    ]);
    await document.fonts.ready;
  } catch {
    /* fall back to whatever is available */
  }
  return { display, body };
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, tracking: number): number {
  let cx = x;
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + tracking;
  }
  return cx - x;
}

function makeCanvas(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return { canvas, ctx };
}

function toTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Solid card behind the text: dark ink on near-opaque paper reads over any background. */
function wash(ctx: CanvasRenderingContext2D, w: number, h: number, alpha: number) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, `rgba(250,247,240,${alpha})`);
  g.addColorStop(1, `rgba(243,238,228,${alpha})`);
  ctx.fillStyle = g;
  const r = w * 0.035;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, r);
  ctx.fill();
  ctx.strokeStyle = "rgba(20,19,15,0.12)";
  ctx.lineWidth = Math.max(2, w / 512);
  ctx.stroke();
}

function drawItem(item: ExperienceItem, index: number, total: number, fonts: Fonts, width: number, size: [number, number]): HTMLCanvasElement {
  const h = Math.round((width * size[1]) / size[0]);
  const { canvas, ctx } = makeCanvas(width, h);
  const u = width / 1024;
  wash(ctx, width, h, 1);
  const pad = 56 * u;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = INK;
  // Label: dates and company.
  ctx.font = `700 ${28 * u}px ${fonts.body}`;
  ctx.fillStyle = ORANGE;
  spaced(ctx, `${item.from} — ${item.to}`.toUpperCase(), pad, pad + 26 * u, 1.6 * u);
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.6;
  const idx = `${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
  ctx.textAlign = "right";
  ctx.fillText(idx, width - pad, pad + 26 * u);
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;
  // Role.
  ctx.font = `800 ${84 * u}px ${fonts.display}`;
  let y = pad + 118 * u;
  for (const line of wrap(ctx, item.role, width - pad * 2)) {
    ctx.fillText(line, pad, y);
    y += 86 * u;
  }
  // Company.
  ctx.font = `600 ${36 * u}px ${fonts.body}`;
  ctx.globalAlpha = 0.75;
  ctx.fillText(item.company, pad, y - 22 * u);
  ctx.globalAlpha = 1;
  y += 46 * u;
  // Points.
  ctx.font = `500 ${33 * u}px ${fonts.body}`;
  for (const pt of item.points) {
    const lines = wrap(ctx, pt, width - pad * 2 - 34 * u);
    ctx.fillStyle = ORANGE;
    ctx.beginPath();
    ctx.arc(pad + 7 * u, y - 11 * u, 6 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    for (const line of lines) {
      ctx.fillText(line, pad + 34 * u, y);
      y += 44 * u;
    }
    y += 10 * u;
  }
  // Tags as filled pills.
  ctx.font = `600 ${24 * u}px ${fonts.body}`;
  let x = pad;
  y = Math.min(y + 26 * u, h - pad * 0.7);
  for (const tag of item.tags) {
    const label = tag;
    const tw = ctx.measureText(label).width + 36 * u;
    if (x + tw > width - pad) break;
    ctx.fillStyle = "rgba(20,19,15,0.08)";
    ctx.beginPath();
    ctx.roundRect(x, y - 33 * u, tw, 48 * u, 24 * u);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillText(label, x + 18 * u, y);
    x += tw + 10 * u;
  }
  return canvas;
}

function drawHeader(fonts: Fonts, width: number): HTMLCanvasElement {
  const h = Math.round((width * HEADER_SIZE[1]) / HEADER_SIZE[0]);
  const { canvas, ctx } = makeCanvas(width, h);
  const u = width / 1024;
  wash(ctx, width, h, 1);
  ctx.fillStyle = ORANGE;
  ctx.font = `700 ${26 * u}px ${fonts.body}`;
  spaced(ctx, `02 — ${experienceYears} YEARS · UI/UX DESIGN`, 56 * u, 70 * u, 2.4 * u);
  ctx.fillStyle = INK;
  ctx.font = `800 ${132 * u}px ${fonts.display}`;
  ctx.fillText("Experience", 50 * u, 204 * u);
  ctx.font = `600 ${32 * u}px ${fonts.body}`;
  ctx.globalAlpha = 0.75;
  ctx.fillText(`UI/UX Designer · ${experienceYears} years of experience`, 56 * u, 276 * u);
  ctx.globalAlpha = 1;
  return canvas;
}

interface PanelRes {
  plate: THREE.BufferGeometry;
  quad: THREE.PlaneGeometry;
  glass: THREE.Material & { opacity: number };
  text: THREE.MeshBasicMaterial;
  texture: THREE.Texture;
  size: [number, number];
}

function makeGlass(mobile: boolean): THREE.Material & { opacity: number } {
  if (mobile) {
    return new THREE.MeshStandardMaterial({ color: PAPER, roughness: 0.4, metalness: 0, transparent: true, opacity: 0.35, depthWrite: false, depthTest: false });
  }
  return new THREE.MeshPhysicalMaterial({
    color: "#FFFFFF",
    roughness: 0.32,
    metalness: 0,
    transmission: 0.6,
    thickness: 0.04,
    ior: 1.45,
    attenuationColor: new THREE.Color(PAPER),
    attenuationDistance: 0.6,
    specularIntensity: 0.6,
    clearcoat: 0.6,
    clearcoatRoughness: 0.15,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    // Drawn over the office (lamp, monitor) so a card is never hidden behind furniture.
    depthTest: false,
  });
}

const lookTarget = new THREE.Vector3();
let cachedLayout: { aspect: number; layout: ReturnType<typeof panelLayout> } | null = null;
function layoutFor(aspect: number) {
  const a = Math.round(aspect * 50) / 50;
  if (!cachedLayout || cachedLayout.aspect !== a) cachedLayout = { aspect: a, layout: panelLayout(experience.length, a) };
  return cachedLayout.layout;
}
const toCam = new THREE.Vector3();

/**
 * Section 2 as frosted glass panels floating around the desk: a header and one panel per
 * experience item (same text as the 2D list, drawn with the site's fonts). They fade in as the
 * character sits, reveal one by one with the 2D timing, the active one glows and drifts toward
 * the camera, and all of them dissolve into the cloud exit.
 */
export default function GlassPanels({ mobile }: { mobile: boolean }) {
  const camera = useThree((st) => st.camera);
  const [res, setRes] = useState<{ header: PanelRes; items: PanelRes[] } | null>(null);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const live = useRef(experience.map(() => ({ op: 0, push: 0 })));
  const headerLive = useRef({ op: 0 });

  useEffect(() => {
    let alive = true;
    let made: { header: PanelRes; items: PanelRes[] } | null = null;
    useStore.getState().addTask("panels", 1);
    loadFonts().then((fonts) => {
      if (!alive) return;
      const P = cine.scene3d.panels;
      const width = mobile ? Math.min(768, P.textureWidth) : P.textureWidth;
      const build = (canvas: HTMLCanvasElement, size: [number, number]): PanelRes => {
        const texture = toTexture(canvas);
        return {
          plate: roundedPlate(size[0], size[1], 0.035, 0.012),
          quad: new THREE.PlaneGeometry(size[0], size[1]),
          glass: makeGlass(mobile),
          // Slightly below white so the paper stays under the bloom threshold: no glow eating the text.
          // Writes depth so depth of field and ambient occlusion see the card, not the desk behind it.
          text: new THREE.MeshBasicMaterial({ map: texture, color: "#DADADA", transparent: true, depthWrite: true, depthTest: false, toneMapped: false }),
          texture,
          size,
        };
      };
      made = {
        header: build(drawHeader(fonts, width), HEADER_SIZE),
        items: experience.map((item, i) => build(drawItem(item, i, experience.length, fonts, width, P.size), P.size)),
      };
      setRes(made);
      useStore.getState().progressTask("panels", 1);
    });
    return () => {
      alive = false;
      const m = made;
      if (!m) return;
      [m.header, ...m.items].forEach((r) => {
        r.plate.dispose();
        r.quad.dispose();
        r.glass.dispose();
        r.text.dispose();
        r.texture.dispose();
      });
    };
  }, [mobile]);


  useFrame((state, dtRaw) => {
    if (!res) return;
    const dt = Math.min(dtRaw, 1 / 20);
    const story = state3d.story;
    if (!story) return;
    const P = cine.scene3d.panels;
    const s = frameState.s;
    const portrait = state3d.aspect < 1;
    const L = layoutFor(state3d.aspect);
    const appear = smoothstep(P.appear[0], P.appear[1], local(story.seg.settle, s));
    const fade = clamp(1 - frameState.light.cloud * 1.6);
    const visible = (s >= story.seg.settle.start ? appear : 0) * fade;
    const active = useStore.getState().activeItem;
    const t = state.clock.elapsedTime;
    const rate = cine.text.itemDuration * 0.6;

    const place = (g: THREE.Group, base: THREE.Vector3, op: number, push: number, i: number) => {
      g.visible = op > 0.005;
      if (!g.visible) return;
      g.position.copy(base);
      g.position.y += Math.sin(t * 0.6 + i * 1.7) * P.float - (1 - op) * 0.12;
      toCam.subVectors(camera.position, g.position).normalize();
      g.position.addScaledVector(toCam, push * P.activePush);
      // Face the camera, staying upright.
      lookTarget.copy(camera.position);
      lookTarget.y = g.position.y + (camera.position.y - g.position.y) * 0.35;
      g.lookAt(lookTarget);
    };

    // Header.
    const hl = headerLive.current;
    const headerTarget = visible * (portrait && active >= 0 ? 0 : 1);
    hl.op = damp(hl.op, headerTarget, rate, dt);
    const hg = groups.current[0];
    if (hg) {
      place(hg, L.header, hl.op, 0, 9);
      res.header.glass.opacity = mobile ? 0.35 * hl.op : hl.op;
      res.header.text.opacity = hl.op;
    }

    // Items: revealed up to the active one (as in 2D), the active one brightest and pushed forward.
    let focusSet = false;
    res.items.forEach((r, i) => {
      const lv = live.current[i];
      let target = i > active ? 0 : i === active ? 1 : P.dimOpacity;
      if (portrait && i !== active) target = 0;
      lv.op = damp(lv.op, target * visible, rate, dt);
      lv.push = damp(lv.push, i === active ? 1 : 0, 0.35, dt);
      const g = groups.current[i + 1];
      if (!g) return;
      place(g, L.items[i], lv.op, lv.push, i);
      r.glass.opacity = mobile ? 0.35 * lv.op : lv.op;
      r.text.opacity = lv.op;
      if (i === active && g.visible) {
        state3d.panelFocus.copy(g.position);
        focusSet = true;
      }
    });
    state3d.panelFocusAmount = damp(state3d.panelFocusAmount, focusSet ? visible : 0, 0.5, dt);
  });

  if (!res) return null;
  const all = [res.header, ...res.items];
  return (
    <group>
      {all.map((r, i) => (
        <group key={i} ref={(g) => void (groups.current[i] = g)} visible={false}>
          <mesh geometry={r.plate} material={r.glass} renderOrder={20} />
          <mesh geometry={r.quad} material={r.text} position-z={0.02} renderOrder={21} />
        </group>
      ))}
    </group>
  );
}
