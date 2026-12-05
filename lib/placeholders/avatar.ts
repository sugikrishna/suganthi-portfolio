import type { ClipName } from "@/lib/director";
import { makeCanvas, withAlpha } from "@/lib/placeholders/painter";

/**
 * Procedural stand-in character (cap, glasses, yellow hoodie, black cargos, canvas sneakers),
 * drawn frame by frame for every clip in the Part D manifest. Replaced automatically once
 * /public/avatar/manifest.json exists.
 */

export const PLACEHOLDER_CELL = { width: 200, height: 400, anchorX: 100, anchorY: 390, headTop: 24 };

type View = "front" | "three" | "side" | "back";

interface Leg {
  /** Front/back views: how high the foot is lifted (px). Side view: hip angle (rad, + forward). */
  swing: number;
  /** Side view knee bend (rad). */
  bend: number;
}

interface Arm {
  /** Upper-arm angle from straight down (rad, + toward screen right). */
  a: number;
  /** Elbow bend (rad). */
  b: number;
}

interface Pose {
  view: View;
  breath: number;
  armL: Arm;
  armR: Arm;
  legL: Leg;
  legR: Leg;
  headYaw: number;
  bob: number;
}

const C = {
  hoodie: "#F3E59A",
  hoodieShade: "#D9C66E",
  hoodieLight: "#FFF6C4",
  pants: "#23201E",
  pantsLight: "#3A3532",
  skin: "#E8B795",
  skinShade: "#C98F70",
  hair: "#3A2A22",
  cap: "#1D1C1B",
  shoe: "#1E1D1C",
  sole: "#F1EEE6",
  glasses: "#9AA0A6",
  ink: "#2A1F1A",
};

const HIP_Y = -186;
const SHOULDER_Y = -292;
const HEAD_Y = -330;
const THIGH = 96;
const SHIN = 92;
const UPPER_ARM = 64;
const FOREARM = 60;

function limb(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, b: number, l1: number, l2: number, width: number, color: string): [number, number] {
  const ex = x + Math.sin(a) * l1;
  const ey = y + Math.cos(a) * l1;
  const a2 = a + b;
  const hx = ex + Math.sin(a2) * l2;
  const hy = ey + Math.cos(a2) * l2;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(ex, ey);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  return [hx, hy];
}

function hand(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = C.skin;
  ctx.beginPath();
  ctx.arc(x, y, 9, 0, Math.PI * 2);
  ctx.fill();
}

function shoe(ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, view: View): void {
  ctx.fillStyle = C.sole;
  ctx.beginPath();
  if (view === "side") ctx.ellipse(x + dir * 10, y - 4, 22, 7, 0, 0, Math.PI * 2);
  else ctx.ellipse(x, y - 4, 15, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = C.shoe;
  ctx.beginPath();
  if (view === "side") ctx.ellipse(x + dir * 8, y - 12, 19, 9, 0, Math.PI, Math.PI * 2);
  else ctx.ellipse(x, y - 12, 13, 10, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = C.sole;
  ctx.fillRect(x - 3 + (view === "side" ? dir * 12 : 0), y - 18, 6, 3);
}

function legsFrontBack(ctx: CanvasRenderingContext2D, p: Pose, squash: number): void {
  const spread = 17 * squash;
  for (const [side, leg] of [
    [-1, p.legL],
    [1, p.legR],
  ] as const) {
    const hx = side * spread;
    const lift = leg.swing;
    const fx = side * (spread + 3);
    const fy = -lift;
    const kx = (hx + fx) / 2 + side * lift * 0.25;
    const ky = (HIP_Y + fy) / 2 + lift * 0.3;
    ctx.strokeStyle = C.pants;
    ctx.lineWidth = 34 * squash + 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(hx, HIP_Y);
    ctx.lineTo(kx, ky);
    ctx.lineTo(fx, fy - 14);
    ctx.stroke();
    ctx.fillStyle = C.pantsLight;
    ctx.fillRect(hx + side * 12 * squash - 9, HIP_Y + 60, 16 * squash, 24);
    ctx.fillRect(kx + side * 10 * squash - 8, ky + 22, 14 * squash, 20);
    shoe(ctx, fx, fy, side, p.view);
  }
}

function legsSide(ctx: CanvasRenderingContext2D, p: Pose, dir: number): void {
  for (const [leg, shade] of [
    [p.legR, 0.25],
    [p.legL, 0],
  ] as const) {
    const a = leg.swing * dir;
    const [fx, fy] = limb(ctx, 0, HIP_Y, a, -leg.bend * dir, THIGH, SHIN, 34, shade > 0 ? "#171514" : C.pants);
    ctx.fillStyle = C.pantsLight;
    ctx.save();
    ctx.translate(Math.sin(a) * THIGH * 0.55, HIP_Y + Math.cos(a) * THIGH * 0.55);
    ctx.rotate(-a);
    ctx.fillRect(-6, -10, 14, 22);
    ctx.restore();
    shoe(ctx, fx, fy + 10, dir, "side");
  }
}

function torso(ctx: CanvasRenderingContext2D, p: Pose, w: number, back: boolean): void {
  const b = p.breath * 2.5;
  ctx.fillStyle = C.hoodie;
  ctx.beginPath();
  ctx.moveTo(-w / 2 - 6, SHOULDER_Y + 14 - b);
  ctx.quadraticCurveTo(-w / 2 - 10, SHOULDER_Y - 6 - b, -w / 4, SHOULDER_Y - 10 - b);
  ctx.lineTo(w / 4, SHOULDER_Y - 10 - b);
  ctx.quadraticCurveTo(w / 2 + 10, SHOULDER_Y - 6 - b, w / 2 + 6, SHOULDER_Y + 14 - b);
  ctx.lineTo(w / 2 + 2, HIP_Y + 18);
  ctx.quadraticCurveTo(0, HIP_Y + 28, -w / 2 - 2, HIP_Y + 18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = C.hoodieShade;
  ctx.fillRect(-w / 2 - 2, HIP_Y + 6, w + 4, 14);
  ctx.fillStyle = withAlpha(C.hoodieLight, 0.6);
  ctx.fillRect(w * 0.18, SHOULDER_Y, w * 0.18, HIP_Y - SHOULDER_Y);
  if (back) {
    ctx.fillStyle = C.hoodieShade;
    ctx.beginPath();
    ctx.ellipse(0, SHOULDER_Y + 10, w * 0.3, 22, 0, 0, Math.PI);
    ctx.fill();
  } else if (w > 50) {
    ctx.fillStyle = C.hoodieShade;
    ctx.beginPath();
    ctx.moveTo(-w * 0.32, HIP_Y - 8);
    ctx.lineTo(-w * 0.22, HIP_Y - 46);
    ctx.lineTo(w * 0.22, HIP_Y - 46);
    ctx.lineTo(w * 0.32, HIP_Y - 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#B7B1A6";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, SHOULDER_Y - 4);
    ctx.lineTo(-9, SHOULDER_Y + 44);
    ctx.moveTo(8, SHOULDER_Y - 4);
    ctx.lineTo(9, SHOULDER_Y + 44);
    ctx.stroke();
  }
}

function head(ctx: CanvasRenderingContext2D, p: Pose): void {
  const yaw = p.view === "side" ? 1 : p.view === "three" ? 0.35 + p.headYaw * 0.4 : p.headYaw * 0.5;
  const y = HEAD_Y - p.breath * 2.5;
  if (p.view === "back") {
    ctx.fillStyle = C.hair;
    ctx.beginPath();
    ctx.ellipse(0, y + 18, 33, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.cap;
    ctx.beginPath();
    ctx.ellipse(0, y - 10, 34, 26, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-34, y - 12, 68, 8);
    ctx.fillStyle = C.hair;
    ctx.fillRect(-10, y - 6, 20, 10);
    return;
  }
  const fx = yaw * 12;
  // Hair behind
  ctx.fillStyle = C.hair;
  ctx.beginPath();
  ctx.ellipse(-fx * 0.6, y + 22, 34, 46, 0, 0, Math.PI * 2);
  ctx.fill();
  // Neck and face
  ctx.fillStyle = C.skinShade;
  ctx.fillRect(-9, y + 24, 18, 22);
  ctx.fillStyle = C.skin;
  ctx.beginPath();
  ctx.ellipse(fx * 0.5, y + 4, 27 - Math.abs(yaw) * 4, 32, 0, 0, Math.PI * 2);
  ctx.fill();
  if (p.view === "side") {
    ctx.beginPath();
    ctx.ellipse(fx * 0.5 + 24, y + 6, 6, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fringe
  ctx.fillStyle = C.hair;
  ctx.beginPath();
  ctx.ellipse(fx * 0.3 - 4, y - 14, 28, 14, -0.15, 0, Math.PI * 2);
  ctx.fill();
  // Glasses, eyes, mouth
  const ex = fx;
  ctx.strokeStyle = C.glasses;
  ctx.lineWidth = 3;
  const lens = (cx: number) => {
    ctx.beginPath();
    ctx.roundRect(cx - 9, y - 2, 18, 14, 4);
    ctx.stroke();
  };
  if (p.view !== "side") lens(ex - 12);
  lens(ex + 12);
  ctx.fillStyle = C.ink;
  if (p.view !== "side") {
    ctx.beginPath();
    ctx.arc(ex - 12 + p.headYaw * 2, y + 5, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(ex + 12 + p.headYaw * 2, y + 5, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#A2543E";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(ex + 2, y + 18, 7, 0.2, Math.PI - 0.2);
  ctx.stroke();
  // Cap
  ctx.fillStyle = C.cap;
  ctx.beginPath();
  ctx.ellipse(fx * 0.25, y - 16, 33, 24, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  if (p.view === "side") ctx.ellipse(fx * 0.25 + 30, y - 16, 24, 6, 0, 0, Math.PI * 2);
  else ctx.ellipse(fx * 0.9, y - 15, 30, 8, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPose(ctx: CanvasRenderingContext2D, p: Pose): void {
  ctx.save();
  ctx.translate(PLACEHOLDER_CELL.anchorX, PLACEHOLDER_CELL.anchorY);
  if (p.view === "side") {
    // Plant the lowest foot on the ground.
    const footY = (leg: Leg) => HIP_Y + Math.cos(leg.swing) * THIGH + Math.cos(leg.swing - leg.bend) * SHIN;
    const lowest = Math.max(footY(p.legL), footY(p.legR));
    ctx.translate(0, -lowest - 10);
    legsSide(ctx, p, 1);
    limb(ctx, 0, SHOULDER_Y + 10, p.armR.a, p.armR.b, UPPER_ARM, FOREARM, 24, C.hoodieShade);
    torso(ctx, p, 46, false);
    head(ctx, p);
    const [hx, hy] = limb(ctx, 0, SHOULDER_Y + 10, p.armL.a, p.armL.b, UPPER_ARM, FOREARM, 25, C.hoodie);
    hand(ctx, hx, hy);
  } else {
    ctx.translate(0, p.bob);
    const back = p.view === "back";
    const squash = p.view === "three" ? 0.88 : 1;
    const tw = 88 * squash;
    legsFrontBack(ctx, p, squash);
    const armX = tw / 2 + 4;
    if (back) {
      torso(ctx, p, tw, true);
      head(ctx, p);
    }
    const [lx, ly] = limb(ctx, -armX, SHOULDER_Y + 8, p.armL.a, p.armL.b, UPPER_ARM, FOREARM, 25, C.hoodie);
    const [rx, ry] = limb(ctx, armX, SHOULDER_Y + 8, p.armR.a, p.armR.b, UPPER_ARM, FOREARM, 25, C.hoodie);
    if (!back) {
      torso(ctx, p, tw, false);
      head(ctx, p);
      limb(ctx, -armX, SHOULDER_Y + 8, p.armL.a, p.armL.b, UPPER_ARM, FOREARM, 25, C.hoodie);
      limb(ctx, armX, SHOULDER_Y + 8, p.armR.a, p.armR.b, UPPER_ARM, FOREARM, 25, C.hoodie);
    }
    hand(ctx, lx, ly);
    hand(ctx, rx, ry);
  }
  ctx.restore();
}

const rest = (): Pose => ({
  view: "front",
  breath: 0,
  armL: { a: 0.12, b: 0.1 },
  armR: { a: -0.12, b: -0.1 },
  legL: { swing: 0, bend: 0 },
  legR: { swing: 0, bend: 0 },
  headYaw: 0,
  bob: 0,
});

function smooth(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

export interface PlaceholderClipSpec {
  frameCount: number;
  loop: boolean;
  contacts: number[];
  strideMeters: number;
  pose: (f: number, n: number) => Pose;
}

export const PLACEHOLDER_CLIPS: Record<ClipName, PlaceholderClipSpec> = {
  wave_front: {
    frameCount: 40,
    loop: false,
    contacts: [],
    strideMeters: 0,
    pose: (f, n) => {
      const t = f / (n - 1);
      const p = rest();
      const raise = smooth(t / 0.22) * (1 - smooth((t - 0.86) / 0.14));
      const wave = t > 0.2 && t < 0.88 ? Math.sin((t - 0.2) * Math.PI * 2 * 4.5) * 0.45 : 0;
      p.armR = { a: -0.12 - raise * 2.3, b: -raise * (0.9 + wave) };
      p.breath = Math.sin(t * Math.PI * 2) * 0.5 + 0.5;
      p.headYaw = raise * 0.15;
      return p;
    },
  },
  turn_to_door: {
    frameCount: 18,
    loop: false,
    contacts: [],
    strideMeters: 0,
    pose: (f, n) => {
      const t = f / (n - 1);
      const p = rest();
      p.view = t < 0.22 ? "front" : t < 0.5 ? "three" : t < 0.75 ? "side" : "back";
      if (p.view === "side") {
        p.legL = { swing: 0.12, bend: 0.1 };
        p.legR = { swing: -0.1, bend: 0.05 };
        p.armL = { a: 0.1, b: 0.2 };
        p.armR = { a: -0.1, b: 0.2 };
      }
      p.legR.swing = p.view === "side" ? p.legR.swing : Math.sin(t * Math.PI) * 8;
      return p;
    },
  },
  walk_back_loop: {
    frameCount: 24,
    loop: true,
    contacts: [0, 12],
    strideMeters: 1.3,
    pose: (f, n) => {
      const p = rest();
      p.view = "back";
      const h = n / 2;
      const liftR = f < h ? Math.sin((Math.PI * f) / h) * 18 : 0;
      const liftL = f >= h ? Math.sin((Math.PI * (f - h)) / h) * 18 : 0;
      p.legL = { swing: liftL, bend: 0 };
      p.legR = { swing: liftR, bend: 0 };
      const swing = Math.cos((2 * Math.PI * f) / n) * 0.35;
      p.armL = { a: 0.12 + swing * 0.3, b: 0.15 };
      p.armR = { a: -0.12 + swing * 0.3, b: -0.15 };
      p.bob = Math.cos((4 * Math.PI * f) / n) * 3;
      return p;
    },
  },
  walk_side_loop: {
    frameCount: 24,
    loop: true,
    contacts: [0, 12],
    strideMeters: 1.3,
    pose: (f, n) => {
      const p = rest();
      p.view = "side";
      const phi = (2 * Math.PI * f) / n;
      p.legL = { swing: 0.42 * Math.cos(phi), bend: Math.max(0, -Math.sin(phi)) * 0.9 };
      p.legR = { swing: -0.42 * Math.cos(phi), bend: Math.max(0, Math.sin(phi)) * 0.9 };
      p.armL = { a: -0.45 * Math.cos(phi), b: -0.35 };
      p.armR = { a: 0.45 * Math.cos(phi), b: -0.35 };
      return p;
    },
  },
  stop_turn_to_camera: {
    frameCount: 18,
    loop: false,
    contacts: [],
    strideMeters: 0,
    pose: (f, n) => {
      const t = f / (n - 1);
      const p = rest();
      if (t < 0.4) {
        p.view = "side";
        const k = 1 - t / 0.4;
        p.legL = { swing: 0.3 * k, bend: 0.1 * k };
        p.legR = { swing: -0.3 * k, bend: 0.2 * k };
        p.armL = { a: -0.3 * k, b: -0.3 };
        p.armR = { a: 0.3 * k, b: -0.3 };
      } else {
        p.view = "three";
        p.breath = smooth((t - 0.4) / 0.6) * 0.5;
      }
      return p;
    },
  },
  idle_loop: {
    frameCount: 48,
    loop: true,
    contacts: [],
    strideMeters: 0,
    pose: (f, n) => {
      const p = rest();
      p.view = "three";
      p.breath = 0.5 + 0.5 * Math.sin((2 * Math.PI * f) / n);
      p.armL.a += Math.sin((2 * Math.PI * f) / n) * 0.02;
      return p;
    },
  },
  look_left: {
    frameCount: 12,
    loop: false,
    contacts: [],
    strideMeters: 0,
    pose: (f, n) => {
      const p = rest();
      p.view = "three";
      p.breath = 0.5;
      p.headYaw = -smooth(f / (n - 1)) * 1.4;
      return p;
    },
  },
  look_right: {
    frameCount: 12,
    loop: false,
    contacts: [],
    strideMeters: 0,
    pose: (f, n) => {
      const p = rest();
      p.view = "three";
      p.breath = 0.5;
      p.headYaw = smooth(f / (n - 1)) * 1.0;
      return p;
    },
  },
};

/** Paints every frame of a clip into a single atlas canvas. */
export function paintPlaceholderClip(clip: ClipName): { canvas: HTMLCanvasElement; cols: number; rows: number } {
  const spec = PLACEHOLDER_CLIPS[clip];
  const cols = Math.min(8, spec.frameCount);
  const rows = Math.ceil(spec.frameCount / cols);
  const { width, height } = PLACEHOLDER_CELL;
  const { canvas, ctx } = makeCanvas(cols * width, rows * height);
  for (let f = 0; f < spec.frameCount; f++) {
    ctx.save();
    ctx.translate((f % cols) * width, Math.floor(f / cols) * height);
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.clip();
    drawPose(ctx, spec.pose(f, spec.frameCount));
    ctx.restore();
  }
  return { canvas, cols, rows };
}
