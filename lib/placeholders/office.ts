import { rng } from "@/lib/math";
import {
  addPaintTexture,
  blob,
  makeCanvas,
  mix,
  paintCloud,
  radialGlow,
  rectHole,
  roughPoly,
  softenEdges,
  strokes,
  vGradient,
  withAlpha,
} from "@/lib/placeholders/painter";

/** Sunlit painted office interior. */

/** Window openings on the back wall, as fractions of the wall (x, w) and height (top, bottom). */
export const WINDOW_SLOTS = [0.2, 0.43, 0.66].map((x) => ({ x, w: 0.15, top: 0.12, bottom: 0.82 }));

function view(w: number, h: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  vGradient(ctx, 0, 0, w, h, [
    [0, "#8FB7DA"],
    [0.45, "#CFE2F1"],
    [0.7, "#F6D8AA"],
    [1, "#E9A973"],
  ]);
  radialGlow(ctx, w * 0.6, h * 0.62, h * 0.5, "#FFE6BC", 0.8);
  const r = rng(201);
  for (let i = 0; i < 6; i++) paintCloud(ctx, w * (0.1 + r() * 0.8), h * (0.2 + r() * 0.25), w * 0.16, h * 0.08, 210 + i, 1);
  let x = 0;
  let i = 0;
  while (x < w) {
    const bw = 50 + r() * 120;
    const bh = h * (0.12 + r() * 0.3);
    ctx.fillStyle = mix("#A7B4C9", "#C9B6A8", r());
    roughPoly(ctx, [[x, h], [x, h - bh], [x + bw, h - bh], [x + bw, h]], 2, 230 + i, 8);
    ctx.fill();
    ctx.fillStyle = withAlpha("#F5D3A2", 0.5);
    ctx.fillRect(x + bw * 0.8, h - bh, bw * 0.2, bh);
    x += bw * 0.9;
    i++;
  }
  addPaintTexture(ctx, w, h, 0.18, 21);
  return canvas;
}

function wallBase(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  vGradient(ctx, 0, 0, w, h, [
    [0, "#EADCC6"],
    [0.7, "#E2CFB2"],
    [1, "#C9AE8C"],
  ]);
  ctx.fillStyle = "#9C7A5C";
  ctx.fillRect(0, h * 0.93, w, h * 0.07);
  strokes(ctx, 0, 0, w, h, ["#F3E8D6", "#D7C2A2", "#CDB592"], 900, seed, 40, 8, 0.2);
}

function windowsWall(w: number, h: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  wallBase(ctx, w, h, 241);
  for (const s of WINDOW_SLOTS) {
    const x = s.x * w;
    const ww = s.w * w;
    const top = s.top * h;
    const bottom = s.bottom * h;
    radialGlow(ctx, x + ww / 2, (top + bottom) / 2, ww * 1.6, "#FFD9A6", 0.55);
    ctx.fillStyle = "#6F4F3B";
    ctx.fillRect(x - 12, top - 12, ww + 24, bottom - top + 24);
  }
  addPaintTexture(ctx, w, h, 0.18, 22);
  for (const s of WINDOW_SLOTS) {
    const x = s.x * w;
    const ww = s.w * w;
    const top = s.top * h;
    const bottom = s.bottom * h;
    rectHole(ctx, x, top, ww, bottom - top, ww / 2);
    ctx.strokeStyle = "#6F4F3B";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x + ww / 2, top);
    ctx.lineTo(x + ww / 2, bottom);
    for (let k = 1; k < 4; k++) {
      const y = top + ww / 2 + ((bottom - top - ww / 2) * k) / 4;
      ctx.moveTo(x, y);
      ctx.lineTo(x + ww, y);
    }
    ctx.stroke();
  }
  return canvas;
}

function sideWall(w: number, h: number, seed: number, withArt: boolean): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  wallBase(ctx, w, h, seed);
  const r = rng(seed);
  if (withArt) {
    for (let i = 0; i < 3; i++) {
      const x = w * (0.2 + i * 0.22);
      const y = h * (0.25 + r() * 0.08);
      const fw = w * 0.1;
      const fh = h * 0.28;
      ctx.fillStyle = "#5E4433";
      ctx.fillRect(x - 6, y - 6, fw + 12, fh + 12);
      vGradient(ctx, x, y, fw, fh, [
        [0, mix("#8FB7DA", "#F2B45B", r())],
        [1, mix("#E07A3C", "#2F5E57", r())],
      ]);
      ctx.fillStyle = withAlpha("#EFE9DC", 0.7);
      blob(ctx, x + fw * 0.5, y + fh * 0.6, fw * 0.25, seed + i, 0.3);
      ctx.fill();
    }
  }
  vGradient(ctx, 0, 0, w, h, [
    [0, "rgba(255,210,150,0.12)"],
    [1, "rgba(80,50,30,0.12)"],
  ]);
  addPaintTexture(ctx, w, h, 0.2, seed);
  return canvas;
}

function floor(w: number, h: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  const r = rng(251);
  const plank = h / 14;
  for (let i = 0; i < 14; i++) {
    let x = -r() * 200;
    while (x < w) {
      const len = 220 + r() * 260;
      ctx.fillStyle = mix("#B07A4F", "#D3A06C", r());
      ctx.fillRect(x, i * plank, len, plank - 3);
      x += len + 3;
    }
  }
  ctx.fillStyle = withAlpha("#5E3B26", 0.5);
  for (let i = 0; i < 14; i++) ctx.fillRect(0, i * plank + plank - 3, w, 3);
  // Sun patches from the windows (window wall is at the top of this texture).
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const x of [0.25, 0.5, 0.73]) {
    ctx.fillStyle = withAlpha("#FFB66E", 0.22);
    roughPoly(ctx, [[w * (x - 0.05), h * 0.02], [w * (x + 0.05), h * 0.02], [w * (x + 0.11), h * 0.5], [w * (x - 0.03), h * 0.5]], 3, 260 + x * 10, 10);
    ctx.fill();
  }
  ctx.restore();
  strokes(ctx, 0, 0, w, h, ["#8C5A38", "#E1B386", "#A06C45"], 1200, 252, 40, 3, 0.25);
  addPaintTexture(ctx, w, h, 0.22, 23);
  return canvas;
}

function ceiling(w: number, h: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  vGradient(ctx, 0, 0, w, h, [
    [0, "#E9DCC7"],
    [1, "#CDB89A"],
  ]);
  ctx.fillStyle = "#A9845F";
  for (let i = 1; i < 6; i++) ctx.fillRect(0, (i * h) / 6, w, 14);
  addPaintTexture(ctx, w, h, 0.18, 24);
  return canvas;
}

function shelves(w: number, h: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = "#7A5238";
  roughPoly(ctx, [[0, h], [0, 0], [w, 0], [w, h]], 2, 271, 10);
  ctx.fill();
  const r = rng(272);
  const rows = 5;
  const books = ["#2F5E57", "#A3412E", "#E3C7A1", "#3E4F66", "#E07A3C", "#F2B45B", "#6E4A6B", "#EFE9DC"];
  for (let row = 0; row < rows; row++) {
    const y0 = h * 0.04 + (row * h * 0.92) / rows;
    const rh = (h * 0.92) / rows;
    ctx.fillStyle = "#4E3324";
    ctx.fillRect(w * 0.04, y0, w * 0.92, rh - 12);
    let x = w * 0.05;
    while (x < w * 0.93) {
      const bw = 14 + r() * 26;
      const bh = rh * (0.55 + r() * 0.35);
      if (r() > 0.88) {
        ctx.fillStyle = "#3F5B3A";
        blob(ctx, x + 30, y0 + rh - 40, 34, 280 + x, 0.4);
        ctx.fill();
        x += 70;
        continue;
      }
      ctx.fillStyle = books[Math.floor(r() * books.length)];
      ctx.fillRect(x, y0 + rh - 12 - bh, bw, bh);
      ctx.fillStyle = withAlpha("#FFF3DC", 0.25);
      ctx.fillRect(x + bw * 0.7, y0 + rh - 12 - bh, bw * 0.15, bh);
      x += bw + 2;
    }
    ctx.fillStyle = "#9A6B48";
    ctx.fillRect(0, y0 + rh - 12, w, 12);
  }
  addPaintTexture(ctx, w, h, 0.2, 25);
  return softenEdges(canvas, 1);
}

function desks(w: number, h: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  const top = h * 0.55;
  ctx.fillStyle = "#6B4A34";
  ctx.fillRect(w * 0.06, top + 26, 26, h - top - 26);
  ctx.fillRect(w * 0.92, top + 26, 26, h - top - 26);
  ctx.fillRect(w * 0.5, top + 26, 22, h - top - 26);
  ctx.fillStyle = "#C18A5A";
  roughPoly(ctx, [[w * 0.02, top], [w * 0.98, top], [w * 0.98, top + 30], [w * 0.02, top + 30]], 2, 291, 8);
  ctx.fill();
  // Monitor
  ctx.fillStyle = "#2E2B2A";
  ctx.fillRect(w * 0.18, top - h * 0.36, w * 0.22, h * 0.3);
  vGradient(ctx, w * 0.19, top - h * 0.34, w * 0.2, h * 0.26, [
    [0, "#8FB7DA"],
    [1, "#E07A3C"],
  ]);
  ctx.fillStyle = "#2E2B2A";
  ctx.fillRect(w * 0.28, top - h * 0.06, w * 0.02, h * 0.06);
  // Lamp
  ctx.strokeStyle = "#2E2B2A";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(w * 0.7, top);
  ctx.lineTo(w * 0.73, top - h * 0.3);
  ctx.lineTo(w * 0.8, top - h * 0.36);
  ctx.stroke();
  ctx.fillStyle = "#E07A3C";
  blob(ctx, w * 0.81, top - h * 0.33, 30, 293, 0.15);
  ctx.fill();
  radialGlow(ctx, w * 0.81, top - h * 0.25, 120, "#FFD9A0", 0.5);
  // Papers, mug, plant
  ctx.fillStyle = "#F3EEE4";
  ctx.fillRect(w * 0.48, top - 10, w * 0.12, 10);
  ctx.fillStyle = "#EFE9DC";
  ctx.fillRect(w * 0.62, top - 34, 26, 34);
  ctx.fillStyle = "#3F5B3A";
  for (let i = 0; i < 7; i++) {
    blob(ctx, w * 0.9 + (i - 3) * 12, top - 60 - (i % 3) * 18, 22, 294 + i, 0.4);
    ctx.fill();
  }
  ctx.fillStyle = "#B5765A";
  ctx.fillRect(w * 0.88, top - 40, 46, 40);
  addPaintTexture(ctx, w, h, 0.2, 26);
  return softenEdges(canvas, 1);
}

function plants(w: number, h: number, seed: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  const r = rng(seed);
  ctx.fillStyle = "#B5765A";
  roughPoly(ctx, [[w * 0.3, h * 0.78], [w * 0.7, h * 0.78], [w * 0.64, h], [w * 0.36, h]], 2, seed, 6);
  ctx.fill();
  const greens = ["#3F5B3A", "#5C7A45", "#2E4A33", "#7F9A55"];
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 2.2;
    const len = h * (0.35 + r() * 0.4);
    const x2 = w / 2 + Math.cos(a) * len * 0.6;
    const y2 = h * 0.78 + Math.sin(a) * len;
    ctx.strokeStyle = "#35502F";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w / 2, h * 0.78);
    ctx.quadraticCurveTo(w / 2, (h * 0.78 + y2) / 2, x2, y2);
    ctx.stroke();
    ctx.fillStyle = greens[Math.floor(r() * greens.length)];
    ctx.save();
    ctx.translate(x2, y2);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.05, h * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = withAlpha("#FFD9A0", 0.35);
    ctx.beginPath();
    ctx.ellipse(w * 0.015, -h * 0.02, w * 0.02, h * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  addPaintTexture(ctx, w, h, 0.2, seed);
  return softenEdges(canvas, 1.5);
}

export function paintOfficeLayer(name: string, w: number, h: number): HTMLCanvasElement {
  switch (name) {
    case "view":
      return view(w, h);
    case "windows":
      return windowsWall(w, h);
    case "interior-left":
      return sideWall(w, h, 261, true);
    case "interior-right":
      return sideWall(w, h, 263, false);
    case "floor":
      return floor(w, h);
    case "ceiling":
      return ceiling(w, h);
    case "shelves":
      return shelves(w, h);
    case "desks":
      return desks(w, h);
    case "plants":
      return plants(w, h, 301);
    case "foreground":
      return plants(w, h, 307);
    default:
      throw new Error(`Unknown office layer ${name}`);
  }
}
