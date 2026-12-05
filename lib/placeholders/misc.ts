import { rng } from "@/lib/math";
import { addPaintTexture, blob, makeCanvas, mix, paintCloud, radialGlow, roughPoly, vGradient, withAlpha } from "@/lib/placeholders/painter";

const CARD_TITLES = ["Kumo", "Hoshi", "Paper Fox", "Lantern", "Tide", "Moss", "Ember", "Atlas", "Drift", "Fable", "Orbit", "Willow", "Saffron", "Harbor", "Quill", "Nimbus"];

/** Painted work thumbnail with a little framed scene and a mono caption. */
export function paintCard(index: number, w: number, h: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h);
  const r = rng(400 + index * 13);
  ctx.fillStyle = "#EFE9DC";
  roughPoly(ctx, [[0, 0], [w, 0], [w, h], [0, h]], 2, 401 + index, 12);
  ctx.fill();
  const pad = w * 0.06;
  const ih = h * 0.74;
  const skyA = mix("#8FB7DA", "#F2B45B", r());
  const skyB = mix("#CFE2F1", "#E07A3C", r() * 0.6);
  vGradient(ctx, pad, pad, w - pad * 2, ih - pad, [
    [0, skyA],
    [1, skyB],
  ]);
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, pad, w - pad * 2, ih - pad);
  ctx.clip();
  radialGlow(ctx, pad + r() * (w - pad * 2), pad + ih * 0.5, w * 0.3, "#FFE3B5", 0.7);
  paintCloud(ctx, w * (0.3 + r() * 0.4), ih * 0.35, w * 0.35, ih * 0.12, 420 + index, 1);
  const hills = 3;
  for (let i = 0; i < hills; i++) {
    ctx.fillStyle = mix(["#2F5E57", "#C9562C", "#3E4F66", "#E07A3C"][Math.floor(r() * 4)], "#EFE9DC", 0.15 * i);
    blob(ctx, w * r(), ih + ih * 0.1, w * (0.35 + r() * 0.3), 430 + index * 3 + i, 0.15);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "#1B1A17";
  ctx.font = `${Math.round(h * 0.085)}px monospace`;
  ctx.fillText(`${String(index + 1).padStart(2, "0")} — ${CARD_TITLES[index % CARD_TITLES.length].toUpperCase()}`, pad, h - h * 0.1);
  addPaintTexture(ctx, w, h, 0.2, 440 + index);
  return canvas;
}

/** 2x2 atlas of autumn leaves. */
export function paintLeafAtlas(size: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(size, size);
  const cell = size / 2;
  const cols = ["#E07A3C", "#F2B45B", "#C9562C", "#EE9447"];
  for (let i = 0; i < 4; i++) {
    const cx = (i % 2) * cell + cell / 2;
    const cy = Math.floor(i / 2) * cell + cell / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = cols[i];
    ctx.beginPath();
    const lobes = i % 2 === 0 ? 5 : 1;
    if (lobes === 1) {
      ctx.ellipse(0, 0, cell * 0.2, cell * 0.4, 0, 0, Math.PI * 2);
    } else {
      for (let k = 0; k <= 60; k++) {
        const a = (k / 60) * Math.PI * 2;
        const rr = cell * (0.28 + 0.12 * Math.abs(Math.sin(a * 2.5)));
        const x = Math.cos(a) * rr;
        const y = Math.sin(a) * rr;
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }
    ctx.fill();
    ctx.strokeStyle = withAlpha("#6E3B22", 0.6);
    ctx.lineWidth = cell * 0.02;
    ctx.beginPath();
    ctx.moveTo(0, cell * 0.42);
    ctx.lineTo(0, -cell * 0.3);
    ctx.stroke();
    ctx.restore();
  }
  addPaintTexture(ctx, size, size, 0.25, 450);
  return canvas;
}
