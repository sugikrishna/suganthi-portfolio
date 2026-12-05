import { createNoise2D, type NoiseFunction2D } from "simplex-noise";
import { rng } from "@/lib/math";

/** Small toolkit that paints soft, brushy placeholder artwork on 2D canvases. */

export type Ctx = CanvasRenderingContext2D;

export function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: false });
  if (!ctx) throw new Error("2D canvas unavailable");
  return { canvas, ctx };
}

export function noise(seed: number): NoiseFunction2D {
  return createNoise2D(rng(seed));
}

export function fbm(n: NoiseFunction2D, x: number, y: number, octaves = 4): number {
  let a = 0.5;
  let f = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += a * n(x * f, y * f);
    norm += a;
    a *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

const textureCache = new Map<string, HTMLCanvasElement>();

/** Low-res fbm field rendered as tinted alpha speckle, used as a paint "tooth" overlay. */
function paintTooth(kind: "dark" | "light", scale: number, seed: number): HTMLCanvasElement {
  const key = `${kind}-${scale}-${seed}`;
  const hit = textureCache.get(key);
  if (hit) return hit;
  const size = 256;
  const { canvas, ctx } = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const n = noise(seed);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = fbm(n, (x / size) * scale, (y / size) * scale, 4);
      const i = (y * size + x) * 4;
      const a = kind === "dark" ? Math.max(0, v) : Math.max(0, -v);
      if (kind === "dark") {
        img.data[i] = 60;
        img.data[i + 1] = 40;
        img.data[i + 2] = 30;
      } else {
        img.data[i] = 255;
        img.data[i + 1] = 246;
        img.data[i + 2] = 228;
      }
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  textureCache.set(key, canvas);
  return canvas;
}

/** Applies painterly tooth over what is already painted, keeping its alpha. */
export function addPaintTexture(ctx: Ctx, w: number, h: number, strength = 0.22, seed = 7): void {
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = strength;
  ctx.drawImage(paintTooth("dark", 6, seed), 0, 0, w, h);
  ctx.globalAlpha = strength * 0.8;
  ctx.drawImage(paintTooth("light", 11, seed + 1), 0, 0, w, h);
  ctx.globalAlpha = strength * 0.5;
  ctx.drawImage(paintTooth("dark", 26, seed + 2), 0, 0, w, h);
  ctx.restore();
}

export function vGradient(ctx: Ctx, x: number, y: number, w: number, h: number, stops: [number, string][]): void {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

export function radialGlow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, withAlpha(color, alpha));
  g.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

export function withAlpha(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

export function mix(a: string, b: string, t: number): string {
  const pa = a.replace("#", "");
  const pb = b.replace("#", "");
  const c = [0, 2, 4].map((o) => {
    const va = parseInt(pa.slice(o, o + 2), 16);
    const vb = parseInt(pb.slice(o, o + 2), 16);
    return Math.round(va + (vb - va) * t)
      .toString(16)
      .padStart(2, "0");
  });
  return `#${c.join("")}`;
}

/** Polygon with noise-jittered edges for a hand-cut feel. */
export function roughPoly(ctx: Ctx, pts: [number, number][], amp: number, seed: number, step = 10): void {
  const n = noise(seed);
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    const len = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.floor(len / step));
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      const j = n(x * 0.02, y * 0.02) * amp;
      const j2 = n(y * 0.02 + 40, x * 0.02) * amp;
      if (i === 0 && k === 0) ctx.moveTo(x + j, y + j2);
      else ctx.lineTo(x + j, y + j2);
    }
  }
  ctx.closePath();
}

/** Irregular round blob. */
export function blob(ctx: Ctx, cx: number, cy: number, r: number, seed: number, wobble = 0.22): void {
  const n = noise(seed);
  ctx.beginPath();
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const rr = r * (1 + wobble * n(Math.cos(a) * 1.3, Math.sin(a) * 1.3));
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** Short translucent brush strokes inside a rectangle. */
export function strokes(ctx: Ctx, x: number, y: number, w: number, h: number, colors: string[], count: number, seed: number, len = 26, width = 6, alpha = 0.35): void {
  const r = rng(seed);
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const sx = x + r() * w;
    const sy = y + r() * h;
    const a = (r() - 0.5) * 0.9;
    ctx.strokeStyle = colors[Math.floor(r() * colors.length)];
    ctx.globalAlpha = alpha * (0.5 + r() * 0.5);
    ctx.lineWidth = width * (0.5 + r());
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + len * 0.5, sy + Math.sin(a) * len * 0.4, sx + Math.cos(a) * len, sy + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();
}

/** Painted cloud: cream body, cool underside, warm sun-side rim. */
export function paintCloud(ctx: Ctx, cx: number, cy: number, w: number, h: number, seed: number, rimSide: number): void {
  const r = rng(seed);
  const puffs = 9 + Math.floor(r() * 6);
  const pts: [number, number, number][] = [];
  for (let i = 0; i < puffs; i++) {
    const t = i / (puffs - 1);
    const px = cx - w / 2 + t * w + (r() - 0.5) * w * 0.08;
    const arch = Math.sin(t * Math.PI);
    const py = cy - arch * h * 0.35 + (r() - 0.5) * h * 0.15;
    const pr = h * (0.28 + arch * 0.32) * (0.8 + r() * 0.4);
    pts.push([px, py, pr]);
  }
  ctx.save();
  for (const [px, py, pr] of pts) {
    ctx.fillStyle = "#AFC3DA";
    blob(ctx, px, py + pr * 0.25, pr, seed + px, 0.12);
    ctx.fill();
  }
  for (const [px, py, pr] of pts) {
    const g = ctx.createLinearGradient(0, py - pr, 0, py + pr);
    g.addColorStop(0, "#FFF6EA");
    g.addColorStop(0.55, "#F3EDE6");
    g.addColorStop(1, "#C3D2E4");
    ctx.fillStyle = g;
    blob(ctx, px, py, pr * 0.92, seed + py, 0.12);
    ctx.fill();
  }
  for (const [px, py, pr] of pts) {
    ctx.fillStyle = withAlpha("#FFC98A", 0.55);
    blob(ctx, px + rimSide * pr * 0.25, py - pr * 0.45, pr * 0.55, seed + pr, 0.2);
    ctx.fill();
  }
  ctx.restore();
}

/** Autumn tree: trunk, branches and clustered leaf masses. */
export function paintTree(ctx: Ctx, w: number, h: number, seed: number): void {
  const r = rng(seed);
  const baseX = w * 0.5;
  ctx.save();
  ctx.strokeStyle = "#5A3A28";
  ctx.lineCap = "round";
  const branch = (x: number, y: number, len: number, ang: number, width: number, depth: number) => {
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo((x + x2) / 2 + (r() - 0.5) * 20, (y + y2) / 2, x2, y2);
    ctx.stroke();
    if (depth > 0) {
      branch(x2, y2, len * 0.72, ang - 0.45 - r() * 0.2, width * 0.66, depth - 1);
      branch(x2, y2, len * 0.72, ang + 0.4 + r() * 0.2, width * 0.66, depth - 1);
    }
  };
  branch(baseX, h, h * 0.32, -Math.PI / 2, w * 0.05, 4);
  const leafColors = ["#E07A3C", "#F2B45B", "#C9562C", "#EE9447", "#B8462A", "#F6C978"];
  const masses = 26;
  for (let i = 0; i < masses; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r());
    const cx = baseX + Math.cos(a) * d * w * 0.36;
    const cy = h * 0.36 + Math.sin(a) * d * h * 0.24;
    const rad = w * (0.09 + r() * 0.08);
    const shade = cy > h * 0.42 ? 0.25 : 0;
    ctx.fillStyle = mix(leafColors[Math.floor(r() * leafColors.length)], "#6E3B22", shade);
    blob(ctx, cx, cy, rad, seed * 31 + i, 0.3);
    ctx.fill();
  }
  // Sun-side highlights (sun is back-right).
  for (let i = 0; i < 14; i++) {
    const cx = baseX + w * (0.05 + r() * 0.3);
    const cy = h * (0.14 + r() * 0.3);
    ctx.fillStyle = withAlpha("#FFD08A", 0.55);
    blob(ctx, cx, cy, w * (0.04 + r() * 0.05), seed * 7 + i, 0.35);
    ctx.fill();
  }
  strokes(ctx, w * 0.1, h * 0.08, w * 0.8, h * 0.55, leafColors, 260, seed + 3, w * 0.03, w * 0.012, 0.5);
  ctx.restore();
}

export function rectHole(ctx: Ctx, x: number, y: number, w: number, h: number, archRadius = 0): void {
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "#000";
  ctx.beginPath();
  if (archRadius > 0) {
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + archRadius);
    ctx.arc(x + w / 2, y + archRadius, w / 2, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  } else {
    ctx.rect(x, y, w, h);
  }
  ctx.fill();
  ctx.restore();
}

/** Softens a canvas' alpha edge by drawing it blurred under itself. */
export function softenEdges(canvas: HTMLCanvasElement, px = 2): HTMLCanvasElement {
  const { canvas: out, ctx } = makeCanvas(canvas.width, canvas.height);
  ctx.filter = `blur(${px}px)`;
  ctx.drawImage(canvas, 0, 0);
  ctx.filter = "none";
  ctx.drawImage(canvas, 0, 0);
  return out;
}
