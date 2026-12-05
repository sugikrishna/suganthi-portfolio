import { doorHoleUv } from "@/lib/config/scenes";
import { rng } from "@/lib/math";
import {
  addPaintTexture,
  blob,
  makeCanvas,
  mix,
  paintCloud,
  paintTree,
  radialGlow,
  rectHole,
  roughPoly,
  softenEdges,
  strokes,
  vGradient,
  withAlpha,
} from "@/lib/placeholders/painter";

/** Golden-hour autumn street, painted procedurally until the real layers are dropped in. */

function sky(w: number, h: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  vGradient(ctx, 0, 0, w, h, [
    [0, "#7FA9D2"],
    [0.35, "#A9C8E4"],
    [0.55, "#CFE2F1"],
    [0.7, "#F4DDBA"],
    [0.77, "#F6C27A"],
    [0.85, "#EFA866"],
    [1, "#D98B5A"],
  ]);
  radialGlow(ctx, w * 0.64, h * 0.76, h * 0.55, "#FFE3B5", 0.85);
  radialGlow(ctx, w * 0.64, h * 0.76, h * 0.12, "#FFF4DC", 1);
  const r = rng(11);
  for (let i = 0; i < 9; i++) {
    const cx = w * (0.05 + r() * 0.9);
    const cy = h * (0.22 + r() * 0.38);
    paintCloud(ctx, cx, cy, w * (0.12 + r() * 0.14), h * (0.07 + r() * 0.06), 100 + i, cx > w * 0.64 ? -1 : 1);
  }
  strokes(ctx, 0, 0, w, h * 0.7, ["#BFD6EC", "#E8F0F7", "#9CBEDF"], 700, 5, 60, 10, 0.18);
  addPaintTexture(ctx, w, h, 0.2, 3);
  return canvas;
}

function farCity(w: number, h: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  const r = rng(21);
  let x = -20;
  let i = 0;
  while (x < w) {
    const bw = 40 + r() * 110;
    const bh = h * (0.25 + r() * r() * 0.7);
    const top = h - bh;
    const base = mix("#9FB0C8", "#B8B2C6", r());
    ctx.fillStyle = base;
    const pts: [number, number][] = [
      [x, h],
      [x, top + 10],
      [x + bw * 0.5, top - (r() > 0.7 ? 30 : 0)],
      [x + bw, top + 10],
      [x + bw, h],
    ];
    roughPoly(ctx, pts, 2.5, 300 + i, 8);
    ctx.fill();
    ctx.fillStyle = withAlpha("#F3CFA0", 0.55);
    ctx.fillRect(x + bw * 0.78, top + 12, bw * 0.2, bh);
    ctx.fillStyle = withAlpha("#FFE7BE", 0.5);
    for (let wy = top + 24; wy < h - 10; wy += 16) {
      for (let wx = x + 8; wx < x + bw - 8; wx += 14) if (r() > 0.72) ctx.fillRect(wx, wy, 4, 6);
    }
    x += bw * (0.75 + r() * 0.4);
    i++;
  }
  vGradient(ctx, 0, h * 0.55, w, h * 0.45, [
    [0, "rgba(239,220,190,0)"],
    [1, "rgba(239,214,180,0.55)"],
  ]);
  addPaintTexture(ctx, w, h, 0.16, 4);
  return softenEdges(canvas, 1.5);
}

function midBuildings(w: number, h: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  const r = rng(31);
  const palette = ["#C98B62", "#E3C7A1", "#B5765A", "#D9A877", "#A8735A", "#E8D3B0"];
  let x = 0;
  let i = 0;
  while (x < w * 0.98) {
    const bw = w * (0.08 + r() * 0.08);
    const bh = h * (0.45 + r() * 0.45);
    const top = h - bh;
    const col = palette[i % palette.length];
    ctx.fillStyle = col;
    roughPoly(ctx, [[x, h], [x, top], [x + bw, top], [x + bw, h]], 3, 500 + i, 8);
    ctx.fill();
    ctx.fillStyle = mix(col, "#5B3B2E", 0.45);
    roughPoly(ctx, [[x - 6, top + 4], [x + bw * 0.5, top - h * 0.05], [x + bw + 6, top + 4]], 2, 600 + i, 8);
    ctx.fill();
    ctx.fillStyle = withAlpha("#FFD9A0", 0.35);
    ctx.fillRect(x + bw * 0.82, top, bw * 0.18, bh);
    const cols = 3 + Math.floor(r() * 2);
    for (let wy = top + h * 0.06; wy < h - h * 0.12; wy += h * 0.09) {
      for (let c = 0; c < cols; c++) {
        const wx = x + bw * (0.12 + (c / cols) * 0.8);
        const lit = r() > 0.6;
        ctx.fillStyle = lit ? "#F7CF8A" : mix(col, "#3E4F66", 0.55);
        roughPoly(ctx, [[wx, wy], [wx + bw * 0.13, wy], [wx + bw * 0.13, wy + h * 0.05], [wx, wy + h * 0.05]], 1.2, 700 + i * 31 + c, 6);
        ctx.fill();
      }
    }
    if (r() > 0.5) {
      ctx.fillStyle = r() > 0.5 ? "#2F5E57" : "#A3412E";
      roughPoly(ctx, [[x + bw * 0.08, h - h * 0.12], [x + bw * 0.92, h - h * 0.12], [x + bw * 0.98, h - h * 0.07], [x + bw * 0.02, h - h * 0.07]], 2, 800 + i, 6);
      ctx.fill();
    }
    x += bw;
    i++;
  }
  strokes(ctx, 0, h * 0.2, w, h * 0.8, ["#7A5140", "#F2D5AE", "#C48A63"], 900, 6, 22, 5, 0.2);
  addPaintTexture(ctx, w, h, 0.22, 5);
  return softenEdges(canvas, 1.5);
}

function ground(w: number, h: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.fillStyle = "#CDB99C";
  ctx.fillRect(0, 0, w, h);
  // Road along the length (texture v = depth). Street centre is x = -2 m on a 40 m wide plane.
  const roadL = w * 0.18;
  const roadR = w * 0.42;
  ctx.fillStyle = "#8E8278";
  roughPoly(ctx, [[roadL, 0], [roadR, 0], [roadR, h], [roadL, h]], 4, 41, 12);
  ctx.fill();
  ctx.strokeStyle = withAlpha("#F2E6CF", 0.7);
  ctx.lineWidth = 5;
  ctx.setLineDash([60, 70]);
  ctx.beginPath();
  ctx.moveTo((roadL + roadR) / 2, 0);
  ctx.lineTo((roadL + roadR) / 2, h);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#B49B7E";
  ctx.fillRect(roadR, 0, 10, h);
  ctx.fillRect(roadL - 10, 0, 10, h);
  ctx.strokeStyle = withAlpha("#9C8468", 0.35);
  ctx.lineWidth = 2;
  for (let y = 0; y < h; y += 34) {
    ctx.beginPath();
    ctx.moveTo(roadR + 10, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  const r = rng(43);
  const leaf = ["#E07A3C", "#F2B45B", "#C9562C", "#EE9447"];
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = withAlpha(leaf[Math.floor(r() * leaf.length)], 0.7);
    blob(ctx, r() * w, r() * h, 3 + r() * 5, 900 + i, 0.5);
    ctx.fill();
  }
  // Long warm light stripes and cool shadows.
  for (let i = 0; i < 9; i++) {
    const y = r() * h;
    ctx.fillStyle = withAlpha(i % 2 ? "#FFD7A0" : "#6E7C93", 0.14);
    ctx.fillRect(0, y, w, 30 + r() * 80);
  }
  strokes(ctx, 0, 0, w, h, ["#A99579", "#E3D3BA", "#8D7C6B"], 1600, 7, 18, 4, 0.2);
  addPaintTexture(ctx, w, h, 0.25, 6);
  return canvas;
}

function tree(w: number, h: number, seed: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  paintTree(ctx, w, h, seed);
  addPaintTexture(ctx, w, h, 0.2, seed);
  return softenEdges(canvas, 1.2);
}

function facade(w: number, h: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  const door = doorHoleUv();
  const dx = door.x * w;
  const dy = door.y * h;
  const dw = door.w * w;
  const dh = door.h * h;
  ctx.fillStyle = "#E4CBA3";
  roughPoly(ctx, [[0, h], [0, h * 0.06], [w * 0.55, h * 0.06], [w * 0.55, 0], [w, 0], [w, h]], 3, 51, 10);
  ctx.fill();
  vGradient(ctx, 0, 0, w, h, [
    [0, "rgba(255,214,160,0.35)"],
    [0.6, "rgba(255,214,160,0)"],
    [1, "rgba(90,60,40,0.25)"],
  ]);
  // Cornice and plinth.
  ctx.fillStyle = "#B98C66";
  ctx.fillRect(0, h * 0.06, w * 0.55, h * 0.025);
  ctx.fillRect(w * 0.55, 0, w * 0.45, h * 0.02);
  ctx.fillStyle = "#9E7A5E";
  ctx.fillRect(0, h * 0.93, w, h * 0.07);
  // Brick hints.
  strokes(ctx, 0, h * 0.1, w, h * 0.8, ["#C9A37A", "#F0DDBF", "#B88E67"], 1500, 8, 30, 6, 0.22);
  // Windows with warm interior glow.
  const r = rng(53);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      const wx = w * (0.2 + col * 0.13);
      const wy = h * (0.12 + row * 0.19);
      if (row === 3 && wx < dx + dw + w * 0.04) continue;
      const ww = w * 0.075;
      const wh = h * 0.12;
      ctx.fillStyle = "#6D4E3C";
      ctx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
      const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      g.addColorStop(0, r() > 0.5 ? "#F6C77E" : "#E6A86A");
      g.addColorStop(1, "#B9765A");
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = withAlpha("#FFF1D6", 0.5);
      ctx.fillRect(wx + ww * 0.1, wy, ww * 0.08, wh);
      ctx.strokeStyle = "#6D4E3C";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy);
      ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.moveTo(wx, wy + wh * 0.45);
      ctx.lineTo(wx + ww, wy + wh * 0.45);
      ctx.stroke();
      ctx.fillStyle = "#8A5B3F";
      ctx.fillRect(wx - 10, wy + wh + 6, ww + 20, 8);
    }
  }
  // Door surround, awning and sign.
  ctx.fillStyle = "#5C3E2E";
  ctx.fillRect(dx - dw * 0.14, dy - dh * 0.1, dw * 1.28, dh * 1.1);
  ctx.fillStyle = "#2F5E57";
  roughPoly(ctx, [[dx - dw * 0.35, dy - dh * 0.2], [dx + dw * 1.35, dy - dh * 0.2], [dx + dw * 1.5, dy - dh * 0.06], [dx - dw * 0.5, dy - dh * 0.06]], 2, 57, 6);
  ctx.fill();
  ctx.fillStyle = "#EFE9DC";
  ctx.font = `${Math.round(h * 0.022)}px monospace`;
  ctx.textAlign = "center";
  ctx.fillText("S T U D I O", dx + dw / 2, dy - dh * 0.11);
  radialGlow(ctx, dx + dw * 1.32, dy + dh * 0.3, dw * 0.5, "#FFD28A", 0.6);
  ctx.fillStyle = "#3A2A22";
  ctx.fillRect(dx + dw * 1.28, dy + dh * 0.22, dw * 0.08, dh * 0.14);
  addPaintTexture(ctx, w, h, 0.22, 9);
  rectHole(ctx, dx, dy, dw, dh, dw * 0.5);
  return canvas;
}

function doorGlow(w: number, h: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  vGradient(ctx, 0, 0, w, h, [
    [0, "#F7D3A0"],
    [0.6, "#E9B07A"],
    [1, "#A9754F"],
  ]);
  ctx.fillStyle = withAlpha("#FFF0D2", 0.7);
  ctx.fillRect(w * 0.55, h * 0.1, w * 0.3, h * 0.6);
  ctx.fillStyle = "#7C563F";
  ctx.fillRect(0, h * 0.78, w, h * 0.22);
  ctx.fillStyle = "#3F5B3A";
  blob(ctx, w * 0.2, h * 0.62, w * 0.14, 61, 0.35);
  ctx.fill();
  addPaintTexture(ctx, w, h, 0.2, 10);
  return canvas;
}

function foreground(w: number, h: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  const r = rng(71);
  const cols = ["#C9562C", "#E07A3C", "#8E3A22", "#F2B45B", "#6B4A2B"];
  for (const side of [0, 1]) {
    const cx = side === 0 ? w * 0.06 : w * 0.95;
    for (let i = 0; i < 46; i++) {
      const a = r() * Math.PI;
      const d = r();
      const x = cx + Math.cos(a) * d * w * 0.16 * (side === 0 ? 1 : -1);
      const y = h - Math.sin(a) * d * h * 0.85;
      ctx.fillStyle = mix(cols[Math.floor(r() * cols.length)], "#3A2418", 0.25 + (1 - d) * 0.3);
      blob(ctx, x, y, w * (0.02 + r() * 0.03), 1000 + i + side * 100, 0.45);
      ctx.fill();
    }
  }
  addPaintTexture(ctx, w, h, 0.2, 11);
  return softenEdges(canvas, 2);
}

export function paintStreetLayer(name: string, w: number, h: number): HTMLCanvasElement {
  switch (name) {
    case "sky":
      return sky(w, h);
    case "farcity":
      return farCity(w, h);
    case "midbuildings":
      return midBuildings(w, h);
    case "ground":
      return ground(w, h);
    case "trees-far":
      return tree(w, h, 81);
    case "trees-near":
      return tree(w, h, 83);
    case "trees-right":
      return tree(w, h, 87);
    case "facade":
      return facade(w, h);
    case "doorglow":
      return doorGlow(w, h);
    case "foreground":
      return foreground(w, h);
    default:
      throw new Error(`Unknown street layer ${name}`);
  }
}
