import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";

const ROOTS = ["scenes", "avatar", "cards", "textures", "models", "hdri"];
const FILES = ["preloader.mp4"];

async function walk(dir: string, base: string, out: string[]): Promise<void> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    const full = path.join(dir, name);
    const rel = `${base}/${name}`;
    const info = await stat(full);
    if (info.isDirectory()) {
      // Avatar frame folders can hold hundreds of frames; list only the folder itself.
      if (base === "/avatar") out.push(`${rel}/`);
      else await walk(full, rel, out);
    } else {
      out.push(rel);
    }
  }
}

/** Lists which real assets exist in /public so the client can fall back to placeholders without 404s. */
export async function GET(): Promise<Response> {
  await connection();
  const publicDir = path.join(process.cwd(), "public");
  const files: string[] = [];
  for (const root of ROOTS) await walk(path.join(publicDir, root), `/${root}`, files);
  for (const f of FILES) {
    try {
      await stat(path.join(publicDir, f));
      files.push(`/${f}`);
    } catch {
      /* missing file: placeholder will be used */
    }
  }
  return Response.json({ files }, { headers: { "Cache-Control": "no-store" } });
}
