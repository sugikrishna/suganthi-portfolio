"use client";

import * as THREE from "three";
import { addPaintTexture, fbm, makeCanvas, mix, noise, type Ctx } from "@/lib/placeholders/painter";
import { rng } from "@/lib/math";

/**
 * Procedural textures for the 3D scene (no downloads). Each returns a configured THREE.Texture.
 * Real photo/PBR textures can replace any of these later without touching the scene code.
 */

function tex(canvas: HTMLCanvasElement, repeat: [number, number] = [1, 1], srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

function speckle(ctx: Ctx, w: number, h: number, seed: number, amount: number, dark: string, light: string): void {
  const r = rng(seed);
  for (let i = 0; i < amount; i++) {
    ctx.fillStyle = r() > 0.5 ? dark : light;
    ctx.globalAlpha = 0.05 + r() * 0.12;
    const s = 1 + r() * 2.5;
    ctx.fillRect(r() * w, r() * h, s, s);
  }
  ctx.globalAlpha = 1;
}

/** 2×2 paving slabs (one repeat = 1.2 m). */
export function pavingTexture(repeat: [number, number]): THREE.Texture {
  const S = 512;
  const { canvas, ctx } = makeCanvas(S, S);
  const n = noise(11);
  const r = rng(5);
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 2; i++) {
      const base = mix("#D3CABB", "#C4B9A7", r());
      ctx.fillStyle = base;
      ctx.fillRect(i * 256 + 3, j * 256 + 3, 250, 250);
    }
  }
  const img = ctx.getImageData(0, 0, S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const k = (y * S + x) * 4;
      const v = fbm(n, x / 90, y / 90, 4) * 14;
      img.data[k] += v;
      img.data[k + 1] += v;
      img.data[k + 2] += v * 0.9;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = "rgba(90,78,64,0.55)";
  ctx.lineWidth = 5;
  for (let i = 0; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 256, 0);
    ctx.lineTo(i * 256, S);
    ctx.moveTo(0, i * 256);
    ctx.lineTo(S, i * 256);
    ctx.stroke();
  }
  speckle(ctx, S, S, 3, 2600, "#6B5D4E", "#F4EEE2");
  return tex(canvas, repeat);
}

export function asphaltTexture(repeat: [number, number]): THREE.Texture {
  const S = 512;
  const { canvas, ctx } = makeCanvas(S, S);
  ctx.fillStyle = "#56555A";
  ctx.fillRect(0, 0, S, S);
  const n = noise(21);
  const img = ctx.getImageData(0, 0, S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const k = (y * S + x) * 4;
      const v = fbm(n, x / 60, y / 60, 4) * 18;
      img.data[k] += v;
      img.data[k + 1] += v;
      img.data[k + 2] += v;
    }
  }
  ctx.putImageData(img, 0, 0);
  speckle(ctx, S, S, 9, 9000, "#2B2A2E", "#9A978F");
  return tex(canvas, repeat);
}

export function plasterTexture(color: string, repeat: [number, number], seed = 1): THREE.Texture {
  const S = 512;
  const { canvas, ctx } = makeCanvas(S, S);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, S, S);
  const n = noise(seed);
  const img = ctx.getImageData(0, 0, S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const k = (y * S + x) * 4;
      const v = fbm(n, x / 70, y / 70, 5) * 10;
      img.data[k] += v;
      img.data[k + 1] += v;
      img.data[k + 2] += v * 0.85;
    }
  }
  ctx.putImageData(img, 0, 0);
  addPaintTexture(ctx, S, S, 0.12, seed);
  return tex(canvas, repeat);
}

/** Building face with a grid of windows; width/height in metres. */
export function facadeTexture(widthM: number, heightM: number, wall: string, seed: number, opts: { groundShop?: boolean } = {}): THREE.Texture {
  const ppm = 48;
  const W = Math.min(2048, Math.round(widthM * ppm));
  const H = Math.min(2048, Math.round(heightM * ppm));
  const sx = W / widthM;
  const sy = H / heightM;
  const { canvas, ctx } = makeCanvas(W, H);
  const r = rng(seed);
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, H);
  addPaintTexture(ctx, W, H, 0.14, seed);
  const floorH = 3.4;
  const bayW = 3.0;
  const floors = Math.floor(heightM / floorH);
  const bays = Math.max(1, Math.floor(widthM / bayW));
  const margin = (widthM - bays * bayW) / 2;
  for (let f = 0; f < floors; f++) {
    const y0 = heightM - (f + 1) * floorH;
    // Cornice line between floors.
    ctx.fillStyle = mix(wall, "#000000", 0.08);
    ctx.fillRect(0, (y0 + floorH) * sy - 4, W, 5);
    for (let b = 0; b < bays; b++) {
      const shop = opts.groundShop && f === 0;
      const ww = shop ? bayW * 0.8 : 1.3;
      const wh = shop ? 2.5 : 1.7;
      const x = (margin + b * bayW + (bayW - ww) / 2) * sx;
      const y = (y0 + floorH - (shop ? 0.2 : 0.9) - wh) * sy;
      const lit = r() < 0.22;
      const g = ctx.createLinearGradient(0, y, 0, y + wh * sy);
      g.addColorStop(0, lit ? "#F6D49C" : "#9DB6C9");
      g.addColorStop(1, lit ? "#E2A869" : "#4E6375");
      ctx.fillStyle = "#3B3530";
      ctx.fillRect(x - 5, y - 5, ww * sx + 10, wh * sy + 10);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, ww * sx, wh * sy);
      // Mullions and a curtain on some.
      ctx.fillStyle = "#3B3530";
      ctx.fillRect(x + (ww * sx) / 2 - 2, y, 4, wh * sy);
      if (!shop) ctx.fillRect(x, y + wh * sy * 0.38, ww * sx, 3);
      if (r() < 0.35) {
        ctx.fillStyle = mix("#EFE9DC", "#E07A3C", r() * 0.4);
        ctx.globalAlpha = 0.75;
        ctx.fillRect(x, y, ww * sx * (0.25 + r() * 0.2), wh * sy);
        ctx.globalAlpha = 1;
      }
      // Sill.
      ctx.fillStyle = mix(wall, "#FFFFFF", 0.3);
      ctx.fillRect(x - 8, y + wh * sy + 4, ww * sx + 16, 6);
    }
  }
  return tex(canvas);
}

export function woodFloorTexture(repeat: [number, number]): THREE.Texture {
  const W = 1024;
  const H = 1024;
  const { canvas, ctx } = makeCanvas(W, H);
  const r = rng(31);
  const n = noise(33);
  const plankH = 64;
  for (let row = 0; row < H / plankH; row++) {
    let x = -r() * 300;
    while (x < W) {
      const len = 260 + r() * 360;
      const base = mix("#C08A57", "#A8703F", r());
      ctx.fillStyle = base;
      ctx.fillRect(x, row * plankH, len, plankH);
      ctx.strokeStyle = "rgba(60,36,18,0.55)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, row * plankH, len, plankH);
      x += len;
    }
  }
  const img = ctx.getImageData(0, 0, W, H);
  for (let y = 0; y < H; y++) {
    for (let xx = 0; xx < W; xx++) {
      const k = (y * W + xx) * 4;
      const grain = Math.sin(xx / 7 + fbm(n, xx / 120, y / 18, 3) * 8) * 7 + fbm(n, xx / 40, y / 6, 2) * 10;
      img.data[k] += grain;
      img.data[k + 1] += grain * 0.8;
      img.data[k + 2] += grain * 0.6;
    }
  }
  ctx.putImageData(img, 0, 0);
  return tex(canvas, repeat);
}

export function bookshelfTexture(): THREE.Texture {
  const W = 512;
  const H = 512;
  const { canvas, ctx } = makeCanvas(W, H);
  const r = rng(41);
  ctx.fillStyle = "#5A3D27";
  ctx.fillRect(0, 0, W, H);
  const shelves = 4;
  const colors = ["#E07A3C", "#F2B45B", "#8FB7DA", "#27427A", "#EFE9DC", "#1B1A17", "#B85A3A", "#6F8A5B", "#D9C7A8"];
  for (let s = 0; s < shelves; s++) {
    const top = (s * H) / shelves + 10;
    const bottom = ((s + 1) * H) / shelves - 12;
    let x = 10;
    while (x < W - 14) {
      const bw = 10 + r() * 16;
      const bh = (bottom - top) * (0.65 + r() * 0.33);
      if (r() < 0.1) {
        x += bw * 1.5;
        continue;
      }
      ctx.fillStyle = colors[Math.floor(r() * colors.length)];
      ctx.fillRect(x, bottom - bh, bw, bh);
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(x + 2, bottom - bh + 6, bw - 4, 3);
      x += bw + 1;
    }
    ctx.fillStyle = "#3E2A1B";
    ctx.fillRect(0, bottom, W, 12);
  }
  return tex(canvas);
}

export function bannerTexture(): THREE.Texture {
  const { canvas, ctx } = makeCanvas(256, 512);
  ctx.fillStyle = "#27427A";
  ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = "rgba(239,233,220,0.8)";
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 228, 484);
  ctx.fillStyle = "#EFE9DC";
  ctx.beginPath();
  ctx.moveTo(128, 200);
  ctx.lineTo(206, 236);
  ctx.lineTo(128, 272);
  ctx.lineTo(50, 236);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(88, 250, 80, 40);
  addPaintTexture(ctx, 256, 512, 0.15, 4);
  return tex(canvas);
}

export function signTexture(text: string): THREE.Texture {
  const { canvas, ctx } = makeCanvas(1024, 192);
  ctx.fillStyle = "#2F6F6B";
  ctx.fillRect(0, 0, 1024, 192);
  const display = getComputedStyle(document.body).getPropertyValue("--font-sans-display").trim() || "system-ui, sans-serif";
  ctx.fillStyle = "#EFE9DC";
  ctx.font = `700 110px ${display}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text.split("").join(" "), 512, 104);
  addPaintTexture(ctx, 1024, 192, 0.12, 6);
  return tex(canvas);
}

/** Code editor glow for the monitor. */
export function screenTexture(): THREE.Texture {
  const { canvas, ctx } = makeCanvas(512, 320);
  ctx.fillStyle = "#1B1F2A";
  ctx.fillRect(0, 0, 512, 320);
  const r = rng(77);
  const cols = ["#8FB7DA", "#F2B45B", "#E07A3C", "#CFE2F1", "#9FB98A"];
  for (let line = 0; line < 18; line++) {
    let x = 18 + (line % 4) * 14;
    const y = 20 + line * 16;
    while (x < 470 && r() > 0.12) {
      const w = 14 + r() * 60;
      ctx.fillStyle = cols[Math.floor(r() * cols.length)];
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x, y, w, 6);
      x += w + 8;
    }
  }
  ctx.globalAlpha = 1;
  return tex(canvas);
}

/** Abstract framed print for the office walls, in the site palette. */
export function posterTexture(seed: number): THREE.Texture {
  const { canvas, ctx } = makeCanvas(384, 512);
  const r = rng(seed);
  ctx.fillStyle = "#EFE9DC";
  ctx.fillRect(0, 0, 384, 512);
  const cols = ["#E07A3C", "#F2B45B", "#8FB7DA", "#CFE2F1", "#27427A"];
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = cols[Math.floor(r() * cols.length)];
    ctx.beginPath();
    ctx.arc(60 + r() * 260, 80 + r() * 340, 40 + r() * 90, 0, Math.PI * 2);
    ctx.globalAlpha = 0.85;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  addPaintTexture(ctx, 384, 512, 0.2, seed);
  return tex(canvas);
}

export function rugTexture(): THREE.Texture {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = "#8FB7DA";
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = "#EFE9DC";
  ctx.lineWidth = 14;
  ctx.strokeRect(30, 30, 452, 452);
  ctx.strokeStyle = "#27427A";
  ctx.lineWidth = 6;
  ctx.strokeRect(60, 60, 392, 392);
  speckle(ctx, 512, 512, 12, 6000, "#4F6F8F", "#DDE9F3");
  return tex(canvas);
}

/** Soft round sprite for dust motes. */
export function softDotTexture(): THREE.Texture {
  const { canvas, ctx } = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,255,255,0.5)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return tex(canvas);
}
