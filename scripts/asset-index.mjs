// Writes public/asset-index.json: which real assets exist in /public, so the client can fall back
// to generated placeholders without requesting missing files. Runs before `dev` and `build`
// (the site is a static export, so there is no server to ask at runtime).
import { readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const ROOTS = ["scenes", "avatar", "cards", "textures", "models", "hdri"];
const FILES = ["preloader.mp4"];
const publicDir = path.join(process.cwd(), "public");

async function walk(dir, base, out) {
  let entries;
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

const files = [];
for (const root of ROOTS) await walk(path.join(publicDir, root), `/${root}`, files);
for (const f of FILES) {
  try {
    await stat(path.join(publicDir, f));
    files.push(`/${f}`);
  } catch {
    /* missing file: placeholder will be used */
  }
}
await writeFile(path.join(publicDir, "asset-index.json"), JSON.stringify({ files }));
console.log(`asset-index.json: ${files.length} files`);
