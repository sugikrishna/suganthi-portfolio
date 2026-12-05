#!/usr/bin/env node
/**
 * Avatar pipeline (Part D).
 *   node scripts/process-avatar.mjs        (or: npm run avatar)
 *
 * Input : raw/avatar/<clip>.mp4  — green screen (#00FF00), 24 fps, 1080×1920, locked camera
 * Output: public/avatar/<clip>/0001.webp …          (1024 px tall, transparent)
 *         public/avatar/mobile/<clip>/0001.webp …   (512 px tall)
 *         public/avatar/manifest.json
 *
 * Steps: key (chromakey 0x00FF00:0.10:0.06 → despill → 1 px alpha erode + 1 px feather)
 *        → loop seam crossfade (last 4 frames into first 4)
 *        → union bounding box over ALL frames of ALL clips, anchored at the feet and centred on them
 *        → crop every frame to that box → export 1024 / 512 WebP
 *        → foot-contact detection (lowest opaque pixel in left/right foot regions) → manifest.
 * Manual fields in an existing manifest (footContactsOverride, strideMetersOverride, facing) are kept.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const RAW = path.join(ROOT, "raw", "avatar");
const OUT = path.join(ROOT, "public", "avatar");
const TMP = path.join(os.tmpdir(), "portfolio-avatar");
const FPS = 24;
const HEIGHT_M = 1.75;
const SIZES = [
  { dir: OUT, height: 1024 },
  { dir: path.join(OUT, "mobile"), height: 512 },
];
const CLIPS = [
  { name: "wave_front", loop: false },
  { name: "turn_to_door", loop: false },
  { name: "walk_back_loop", loop: true, walk: true },
  { name: "walk_side_loop", loop: true, walk: true },
  { name: "stop_turn_to_camera", loop: false },
  { name: "idle_loop", loop: true },
  { name: "look_left", loop: false },
  { name: "look_right", loop: false },
];
const SEAM = 4;

function run(cmd, args, { quiet = true } = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) {
    if (!quiet) console.error(r.stderr);
    throw new Error(`${cmd} ${args.join(" ")}\n${r.stderr?.slice(-2000)}`);
  }
  return r.stderr + r.stdout;
}

function requireFfmpeg() {
  const r = spawnSync("ffmpeg", ["-version"], { encoding: "utf8" });
  if (r.status === 0) return;
  const install =
    process.platform === "win32" ? "winget install --id Gyan.FFmpeg -e" : process.platform === "darwin" ? "brew install ffmpeg" : "sudo apt install ffmpeg";
  console.error(`\nffmpeg is not installed. Install it with:\n\n  ${install}\n\nthen open a new terminal and run \`npm run avatar\` again.\n`);
  process.exit(1);
}

const frameFiles = (dir) => readdirSync(dir).filter((f) => f.endsWith(".png")).sort();

/** 1) Key out the green screen to RGBA PNG frames. */
function key(clip) {
  const src = path.join(RAW, `${clip}.mp4`);
  const dst = path.join(TMP, "keyed", clip);
  rmSync(dst, { recursive: true, force: true });
  mkdirSync(dst, { recursive: true });
  const graph =
    `[0:v]fps=${FPS},chromakey=0x00FF00:0.10:0.06,despill=type=green:mix=0.6:expand=0.1,format=rgba,split[c][a];` +
    `[a]alphaextract,erosion,gblur=sigma=0.7[m];[c][m]alphamerge,format=rgba[o]`;
  run("ffmpeg", ["-y", "-v", "error", "-i", src, "-filter_complex", graph, "-map", "[o]", path.join(dst, "%04d.png")]);
  return dst;
}

/** 2) Loop clips: crossfade the last SEAM frames into the first SEAM frames for a perfect seam. */
function crossfadeSeam(dir) {
  const files = frameFiles(dir);
  const n = files.length;
  if (n < SEAM * 3) return;
  for (let i = 0; i < SEAM; i++) {
    const tail = path.join(dir, files[n - SEAM + i]);
    const head = path.join(dir, files[i]);
    const t = (i + 1) / (SEAM + 1);
    const tmp = `${tail}.tmp.png`;
    run("ffmpeg", [
      "-y", "-v", "error", "-i", tail, "-i", head,
      "-filter_complex", `[0:v]format=rgba[a];[1:v]format=rgba[b];[a][b]blend=all_expr='A*(1-${t})+B*${t}'`,
      tmp,
    ]);
    copyFileSync(tmp, tail);
    rmSync(tmp);
  }
}

/** Per-frame bounding boxes of opaque pixels (via ffmpeg bbox on the alpha plane). */
function bboxes(dir, crop) {
  const pre = crop ? `crop=${crop},` : "";
  const out = run("ffmpeg", ["-v", "info", "-i", path.join(dir, "%04d.png"), "-vf", `${pre}alphaextract,bbox=min_val=40`, "-f", "null", "-"]);
  const boxes = [];
  for (const m of out.matchAll(/n:(\d+).*?x1:(\d+) x2:(\d+) y1:(\d+) y2:(\d+)/g)) {
    boxes[Number(m[1])] = { x1: +m[2], x2: +m[3], y1: +m[4], y2: +m[5] };
  }
  return boxes;
}

function probeSize(file) {
  const out = run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file]);
  const [w, h] = out.trim().split(",").map(Number);
  return { w, h };
}

/** Foot contacts: frames where the lowest opaque pixel of a foot region reaches the ground. */
function detectContacts(dir, box) {
  const footH = Math.round(box.h * 0.1);
  const halfW = Math.floor(box.w / 2);
  const regions = {
    left: `${halfW}:${footH}:0:${box.h - footH}`,
    right: `${box.w - halfW}:${footH}:${halfW}:${box.h - footH}`,
  };
  const result = {};
  for (const [side, crop] of Object.entries(regions)) {
    const b = bboxes(dir, crop);
    const lows = b.map((x) => (x ? x.y2 : -1));
    const max = Math.max(...lows);
    const contacts = [];
    for (let i = 0; i < lows.length; i++) {
      const prev = lows[(i - 1 + lows.length) % lows.length];
      const next = lows[(i + 1) % lows.length];
      const grounded = lows[i] >= max - 2;
      const landing = grounded && prev < lows[i] - 0.5 && next >= lows[i] - 1;
      if (landing) contacts.push(i);
    }
    if (contacts.length === 0) contacts.push(lows.indexOf(max));
    result[side] = contacts;
  }
  return result;
}

/** Stride (metres per loop) from horizontal foot spread at contact in the side-walk clip. */
function measureStride(dir, box, contacts) {
  const footH = Math.round(box.h * 0.06);
  const b = bboxes(dir, `${box.w}:${footH}:0:${box.h - footH}`);
  const spreads = [...contacts.left, ...contacts.right].map((i) => (b[i] ? b[i].x2 - b[i].x1 : 0)).filter((v) => v > 0);
  if (spreads.length === 0) return 1.3;
  const spreadPx = spreads.reduce((a, v) => a + v, 0) / spreads.length;
  const footLenPx = box.h * 0.13;
  const stepPx = Math.max(0, spreadPx - footLenPx);
  return Number(((2 * stepPx * HEIGHT_M) / box.charPx).toFixed(3));
}

function main() {
  requireFfmpeg();
  const available = CLIPS.filter((c) => existsSync(path.join(RAW, `${c.name}.mp4`)));
  const missing = CLIPS.filter((c) => !available.includes(c)).map((c) => c.name);
  if (missing.length) {
    console.error(`Missing clips in raw/avatar/: ${missing.join(", ")}.\nAll 8 clips are needed so every frame shares one crop box.`);
    process.exit(1);
  }
  mkdirSync(TMP, { recursive: true });
  const previous = existsSync(path.join(OUT, "manifest.json")) ? JSON.parse(readFileSync(path.join(OUT, "manifest.json"), "utf8")) : null;

  console.log("1/5 keying green screen …");
  const keyed = {};
  for (const c of CLIPS) {
    keyed[c.name] = key(c.name);
    if (c.loop) crossfadeSeam(keyed[c.name]);
    console.log(`   ${c.name}: ${frameFiles(keyed[c.name]).length} frames`);
  }

  console.log("2/5 union bounding box over all frames …");
  const src = probeSize(path.join(keyed.idle_loop, "0001.png"));
  let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity;
  for (const c of CLIPS) {
    for (const b of bboxes(keyed[c.name])) {
      if (!b) continue;
      x1 = Math.min(x1, b.x1); x2 = Math.max(x2, b.x2); y1 = Math.min(y1, b.y1); y2 = Math.max(y2, b.y2);
    }
  }
  // Feet anchor: centre of the idle pose's feet, bottom of the union box.
  const idleFeet = bboxes(keyed.idle_loop, `${src.w}:${Math.round((y2 - y1) * 0.06)}:0:${y2 - Math.round((y2 - y1) * 0.06)}`)[0];
  const anchorX = idleFeet ? Math.round((idleFeet.x1 + idleFeet.x2) / 2) : Math.round((x1 + x2) / 2);
  const margin = Math.round((y2 - y1) * 0.03);
  const half = Math.max(anchorX - x1, x2 - anchorX) + margin;
  const pad = half + margin;
  const box = { w: half * 2, h: y2 - y1 + margin * 2, x: anchorX - half + pad, y: y1 - margin + pad };
  box.w += box.w % 2;
  box.h += box.h % 2;
  box.charPx = y2 - y1;
  console.log(`   box ${box.w}×${box.h}, anchor x ${anchorX}, feet y ${y2}`);

  console.log("3/5 cropping + exporting 1024 / 512 WebP …");
  const cropDir = path.join(TMP, "cropped");
  for (const c of CLIPS) {
    const cd = path.join(cropDir, c.name);
    rmSync(cd, { recursive: true, force: true });
    mkdirSync(cd, { recursive: true });
    const cropGraph = `pad=iw+${pad * 2}:ih+${pad * 2}:${pad}:${pad}:color=0x00000000,crop=${box.w}:${box.h}:${box.x}:${box.y}`;
    run("ffmpeg", ["-y", "-v", "error", "-i", path.join(keyed[c.name], "%04d.png"), "-vf", cropGraph, path.join(cd, "%04d.png")]);
    for (const s of SIZES) {
      const od = path.join(s.dir, c.name);
      rmSync(od, { recursive: true, force: true });
      mkdirSync(od, { recursive: true });
      run("ffmpeg", [
        "-y", "-v", "error", "-i", path.join(cd, "%04d.png"),
        "-vf", `scale=-2:${s.height}:flags=lanczos,format=yuva420p`,
        "-c:v", "libwebp", "-quality", "90", "-alpha_quality", "100", path.join(od, "%04d.webp"),
      ]);
    }
  }

  console.log("4/5 foot contacts + stride …");
  const scale = 1024 / box.h;
  const outW = Math.round((box.w * scale) / 2) * 2;
  const clips = {};
  let sideStride = 1.3;
  const contactsByClip = {};
  for (const c of CLIPS) {
    if (c.walk) contactsByClip[c.name] = detectContacts(path.join(cropDir, c.name), box);
  }
  sideStride = measureStride(path.join(cropDir, "walk_side_loop"), box, contactsByClip.walk_side_loop);
  for (const c of CLIPS) {
    const n = frameFiles(path.join(cropDir, c.name)).length;
    const prev = previous?.clips?.[c.name] ?? {};
    const entry = {
      frameCount: n,
      fps: FPS,
      loop: c.loop,
      anchor: { x: Math.round(outW / 2), y: Math.round((box.h - margin) * scale) },
    };
    if (c.walk) {
      entry.footContacts = contactsByClip[c.name];
      if (prev.footContactsOverride) entry.footContactsOverride = prev.footContactsOverride;
      entry.strideMeters = prev.strideMetersOverride ?? sideStride;
      if (prev.strideMetersOverride) entry.strideMetersOverride = prev.strideMetersOverride;
    }
    if (c.name === "walk_side_loop") entry.facing = prev.facing ?? "right";
    clips[c.name] = entry;
  }

  console.log("5/5 manifest …");
  const manifest = {
    version: 1,
    frame: { width: outW, height: 1024 },
    mobileFrame: { width: Math.round(outW / 4) * 2, height: 512 },
    anchor: { x: Math.round(outW / 2), y: Math.round((box.h - margin) * scale) },
    headTop: Math.round(margin * scale),
    clips,
  };
  writeFileSync(path.join(OUT, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Done. ${Object.values(clips).reduce((a, c) => a + c.frameCount, 0)} frames → public/avatar/. Reload the site; no code changes needed.`);
}

main();
