# Portfolio — Sections 0–2 (cinematic 3D, with the hand-painted 2D version at `?mode=2d`)

Section 1 (street, "Hi") → Section 2 (walk into the studio, Experience),
built with Next.js (App Router, TypeScript, Tailwind), three.js / React Three Fiber / drei,
postprocessing, GSAP ScrollTrigger + Lenis, Framer Motion, maath, zustand and leva.

Everything runs **without any of your assets**: each painting, the avatar, the cards, the leaves and
the textures are generated as placeholders at load time. Drop real files into the paths below
and they are picked up automatically, with no code changes.

## 3D version (default)

The site now opens in **cinematic 3D**. The original painted 2D version is still there at
`/?mode=2d`. Text, section order, nav, links, palette, fonts and the scroll timing are shared: the
2D `SceneDirector` still runs in 3D and drives the HTML (hero text, hint, "Hi" bubble, panel
timing, cloud exit), so every moment happens at the same scroll point as before.

### What changed

| Area | 3D implementation |
| --- | --- |
| Canvas root | `components/three/Scene3D.tsx`: soft PCF shadows, DPR caps, warm-up compile, loader progress, paused while the tab is hidden |
| Story | `lib/three/story.ts` + `components/three/StoryDirector3D.tsx`: intro (walk toward the camera, stop, wave, "Hi"), then the scroll walk along a spline into the studio, sit, type |
| Character | `components/three/Character.tsx`: loads `public/models/avatar.glb` (Draco/Meshopt), otherwise a procedural stand-in (`lib/three/standIn.ts`). 0.4 s crossfades, gait phase from distance walked (no foot sliding), blinking, smile, eyes and head follow the pointer |
| Camera | `components/three/CameraRig3D.tsx`: one continuous damped camera (intro glide → hero → follow cam through the door → slow orbit at the desk → rise into the clouds), held steady: no walk bob, handheld drift or FOV kick, and only a slight pointer parallax (the `camera.handheld`, `walkBob` and `pointer` values in `lib/config/scene3d.ts` turn them back on) |
| World | `components/three/Street.tsx` and `Office.tsx`: street with trees, planters, lamp posts and banners, a studio façade with real window and door openings; the office has desks, a bookshelf, plants and pendant lamps. The desk chair slides in as the character sits |
| Light | `components/three/Lighting.tsx`: sun with soft shadows that follow the action, hemisphere fill, image-based light (`public/hdri/environment.hdr` if present, otherwise built-in light formers), fog, warm interior lights, a gradient sky with drifting clouds |
| Atmosphere | `components/three/Atmosphere.tsx`: sun shafts through the façade windows, dust that only sparkles inside the beams, falling leaves |
| Panels | `components/three/GlassPanels.tsx`: Section 2 as frosted glass panels around the desk, drawn with the site's fonts and revealed with the 2D timing. The HTML list stays in the page for screen readers |
| Post | `components/three/Post3D.tsx`: N8AO ambient occlusion, depth of field on the face (then the panel being read), bloom, doorway exposure, AgX, the site's warm/teal grade and a light vignette (no grain or chromatic aberration, for a clean image; AO fades out while an experience card is being read). Mobile keeps bloom, grade and vignette only and uses fewer particles and smaller shadow maps |

### Realism

- **No preloader.** A plain cover in the page colour hides the scene while it compiles (at most
  10 s), then fades out as the intro starts (`components/ui/ReadyGate.tsx`).
- **Physical sky and light.** The sky is a Rayleigh/Mie atmosphere, and the scene is lit from that
  same sky. The sun is high enough to give the sidewalk direct light with crisp shadows.
- **Physically based surfaces** (`lib/three/surface.ts`):
  - Every procedural texture gets matching normal and roughness maps. Window panes come out smooth
    and reflect the sky.
  - Plain materials get tileable micro-detail: plaster, concrete, wood grain, brushed metal, knit,
    denim, leather and skin pores.
- **Trees.** Canopies are built from thousands of alpha-tested leaf cards, so light breaks
  through them and their shadows are dappled.
- **Post.** 4× MSAA (SMAA on mobile), stronger ambient occlusion, gentler bloom and vignette, no film
  grain and no painted-paper texture. Shadows snap to whole shadow-map texels so they never crawl.
- **Photo-scanned textures and HDRI** (CC0, Poly Haven; credits in `public/textures/pbr/CREDITS.md`):
  - What's covered: paving, asphalt, stucco, interior walls and ceiling, laminate floor, concrete,
    desk wood, and denim on the character's trousers.
  - Scenery uses world-space triplanar mapping (`lib/three/pbr.ts`) for colour, roughness and
    normals, so the photos never stretch on scaled boxes. The character uses normal UVs.
  - The HDRI (`public/hdri/environment.hdr`) lights the scene. On load it is rotated so its sun
    lines up with the scene's sun, its sun hotspot is removed (the directional light supplies the
    sun and shadows), and it is normalised so the sky gives about a quarter of the sun's light.
    The visible background stays the physical sky.
  - Delete any folder in `public/textures/pbr/` (or the HDRI) and that surface falls back to the
    procedural version.
  - Size: about 41 MB in total. For production, convert to KTX2/Basis (for example with
    `gltf-transform` or `toktx`) or drop the 2k sets to 1k.
- **Limits.** The stand-in character is still built from primitives. Your `avatar.glb` is now
  the biggest remaining step toward hyperrealism.

Every 3D number (positions, timings, camera, light, effects) lives in `lib/config/scene3d.ts` and is
editable live under **scene3d** in the `?debug=1` panel. In 3D, debug mode draws the character path
(orange) and the camera path (red).

### Swapping in your character model

1. Make the model by following **[MODEL-SPEC.md](MODEL-SPEC.md)**: an image-to-3D model from your
   avatar art, rigged in Mixamo, with the clips `Idle`, `Walk`, `Wave`, `WalkAway`, `Sit` and
   `Type`, exported from Blender as glTF Binary with Draco.
2. Save it as **`public/models/avatar.glb`**. Reload: it replaces the stand-in automatically, with
   no code changes.
3. Tune under `scene3d.character` if needed:
   - `walkCycleMeters`: the metres covered by one Walk loop; adjust until the feet stop sliding.
   - `glbYawOffsetDeg`: use this if the model faces the wrong way.
   - `heightMeters`: the target height. Models outside 1.3–2.2 m are rescaled.
4. Optional extras are picked up automatically:
   - morph targets whose names contain `blink` and `smile`
   - `LeftEye` / `RightEye` bones, so the eyes follow the pointer
   - skin and fabric materials from the file (subsurface or sheen, if the model has them)
5. Optional HDRI: put `public/hdri/environment.hdr` in place for image-based lighting.

## Run

```bash
npm install
npm run dev          # http://localhost:3000
```

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run build` / `npm start` | Production build / serve it |
| `npm run lint` | ESLint (Next + TypeScript rules) |
| `npx tsc --noEmit` | Type check (strict, no `any`) |
| `npm run avatar` | Avatar pipeline: green-screen videos → keyed WebP frames + `manifest.json` (needs ffmpeg) |

## Debug mode: `?debug=1`

Open `http://localhost:3000/?debug=1`:

- **leva panel** (top right) with every value from `lib/config/cinematics.ts`, grouped as in the file
  (scroll, phases, camera K0–K6, pointer, light, post, text, avatar, world, …). Changes apply live.
- **tools → jump to**: scrub the whole timeline (0 … 1) instantly.
- **Copy JSON**: copies the full, current cinematics config to the clipboard. **Log JSON** prints it to the console.
  To keep your tuning, paste that JSON over `defaultCinematics` in `lib/config/cinematics.ts`
  (same shape; it is a plain object literal).
- **Perf HUD** (bottom right): fps, worst frame, draw calls / triangles for the whole frame including post, textures, geometries, DPR.
- **Camera curves** in the scene: camera path (red) and lookAt path (blue), with the knots.
- **ScrollTrigger markers** (start/end of the pinned stage).
- **Avatar overlay** (top left): current clip and frame, crossfade target and amount, foot-contact
  frames (green) vs. the current frame (red), anchor pixel, and whether frames are real or placeholder.
  A red dot marks the feet pivot in the scene.

## Asset paths and formats

All paths are under `public/`. Formats: `webp` (preferred), `avif`, `png` or `jpg`; the first one
found in that order is used. Paintings should be **sRGB, straight (non-premultiplied) alpha**.
Sizes are the recommended pixel sizes (`px` in `lib/config/scenes.ts`); keep the aspect ratio,
because the world size of each plane is fixed there.

### Street (Section 1 and the walk)

| File | Pixels | Alpha | Notes |
| --- | --- | --- | --- |
| `scenes/street/sky.webp` | 2048×1024 | no | Sky gradient + painted clouds |
| `scenes/street/farcity.webp` | 2048×768 | yes | Distant skyline, bottom edge = horizon |
| `scenes/street/midbuildings.webp` | 2048×1024 | yes | Mid-ground buildings left of the studio |
| `scenes/street/ground.webp` | 1024×1792 | no | Pavement/road seen from above. Top of the image = far (toward the door) |
| `scenes/street/trees-far.webp` | 1024×1280 | yes | Tree, trunk base at bottom-centre |
| `scenes/street/doorglow.webp` | 512×768 | yes | Warm interior glow seen through the open door |
| `scenes/street/facade.webp` | 2048×1536 | yes | Studio façade. **The doorway must be a transparent hole** at x 131–324 px, y 1229–1536 px (UV x 0.064–0.158, y 0.80–1.00); the camera flies through it |
| `scenes/street/trees-near.webp` | 1024×1280 | yes | Tree, left of camera |
| `scenes/street/trees-right.webp` | 1024×1280 | yes | Tree, right (desktop only) |
| `scenes/street/foreground.webp` | 2048×768 | yes | Out-of-focus leaves/bushes in front (desktop only) |

### Office (Section 2)

| File | Pixels | Alpha | Notes |
| --- | --- | --- | --- |
| `scenes/office/view.webp` | 2048×1024 | no | City seen through the windows |
| `scenes/office/floor.webp` | 1024×1024 | no | Wooden floor from above. Top of the image = window wall |
| `scenes/office/ceiling.webp` | 1024×1024 | no | Ceiling from below |
| `scenes/office/windows.webp` | 2048×720 | yes | Window wall. **Glass panes must be transparent** (the view and the light shafts show through) |
| `scenes/office/interior-left.webp` | 2048×720 | yes | Left wall |
| `scenes/office/interior-right.webp` | 2048×720 | yes | Right wall |
| `scenes/office/shelves.webp` | 1024×896 | yes | Bookshelf, base at bottom-centre |
| `scenes/office/desks.webp` | 1536×704 | yes | Desk + monitor |
| `scenes/office/plants.webp` | 768×1024 | yes | Plant (sways gently) |
| `scenes/office/foreground.webp` | 1024×1024 | yes | Close foreground prop (desktop only) |

### Other

| File | Format | Notes |
| --- | --- | --- |
| `cards/01.webp` … `cards/16.webp` | ~768×512 (3:2) | Work thumbnails on the floating card ring around the hero |
| `textures/leaves.webp` | 512×512, alpha | 2×2 atlas of four leaves (each 256×256, stem down) |

### Avatar

Frames are produced by the pipeline (below) or can be supplied by hand in the same layout:

```
public/avatar/manifest.json
public/avatar/<clip>/0001.webp, 0002.webp, …          1024 px tall, transparent, all clips the same canvas size
public/avatar/mobile/<clip>/0001.webp, …              512 px tall (optional; falls back to the 1024 set)
```

Clips (folder names), 24 fps:

| Clip | Loop | Used for |
| --- | --- | --- |
| `wave_front` | no | Hero wave and the "Hi" bubble |
| `turn_to_door` | no | Turn from the camera to the door |
| `walk_back_loop` | yes | Walking away into the studio |
| `walk_side_loop` | yes | Walking across the office (mirrored for the other direction) |
| `stop_turn_to_camera` | no | Stop and turn back to the camera |
| `idle_loop` | yes | Standing while you read the Experience panel |
| `look_left` / `look_right` | no | Head turns following the cursor |

`manifest.json`:

```json
{
  "version": 1,
  "frame": { "width": 512, "height": 1024 },
  "mobileFrame": { "width": 256, "height": 512 },
  "anchor": { "x": 256, "y": 1010 },
  "headTop": 36,
  "clips": {
    "walk_back_loop": {
      "frameCount": 24, "fps": 24, "loop": true,
      "anchor": { "x": 256, "y": 1010 },
      "footContacts": { "left": [0], "right": [12] },
      "footContactsOverride": { "left": [0], "right": [12] },
      "strideMeters": 1.3,
      "facing": "right"
    }
  }
}
```

`anchor` is the feet pivot in desktop-frame pixels (same for every clip after the union crop). The
avatar plane is always 1.75 m tall from `anchor.y` up to `headTop`. `footContacts` are the frames
where each foot lands; they drive the walk speed (one stride per contact pair) and the camera bob.
Anything in `footContactsOverride`, `strideMetersOverride` or `facing` is hand-edited, wins over detection
and survives re-running the pipeline.

## Avatar pipeline (`npm run avatar`)

1. Install ffmpeg (needed only for this step):
   - Windows: `winget install --id Gyan.FFmpeg -e` (then open a new terminal)
   - macOS: `brew install ffmpeg`
   - Linux: `sudo apt install ffmpeg`
2. Put the green-screen recordings in `raw/avatar/<clip>.mp4`, using the clip names above
   (pure #00FF00 background, locked camera, 24 fps, ideally 1080×1920, full body with feet visible).
3. Run `npm run avatar`. For every clip it runs chromakey → despill → 1 px alpha erode and 1 px feather,
   then a 4-frame crossfade on the loop seam. It crops every frame to the union box over **all** clips,
   anchored at the feet, writes 1024 px and 512 px WebP, detects foot contacts and writes `manifest.json`.
4. Reload: the debug overlay should say `real` instead of `placeholder`.

If ffmpeg is missing, the script prints the install command for your OS and stops.

## Where things live

- `lib/config/cinematics.ts`: every number from the spec (single source of truth; what leva edits).
- `lib/config/scenes.ts`: layer list, world sizes, recommended pixel sizes.
- `lib/director.ts`: maps scroll (vh) → camera targets, avatar clip/frame/position and lighting, from one table, so the feet never slide.
- `lib/timeline.ts`: Lenis + the single pinned, scrubbed master timeline, rest-point snapping, reload restore.
- `lib/assets.ts`: real file if present, otherwise placeholder (`public/asset-index.json`, written by `scripts/asset-index.mjs` before `dev` and `build`, lists what exists, so nothing 404s).
- `lib/placeholders/*`: the generated paintings.
- `components/canvas/*`: R3F scene, camera rig, avatar sprite, post chain, debug.
- `components/ui/*`: ready gate (plain fade-in cover, no preloader), top bar, hero text, Experience timeline, cursor, debug panel.
- `scripts/process-avatar.mjs`: avatar pipeline.

Placeholder copy lives in `data/profile.ts` and `data/experience.ts`.

## Deploy (GitHub Pages)

Live at https://sugikrishna.github.io/suganthi-portfolio/

Every push to `main` runs `.github/workflows/deploy-pages.yml`: it builds the static export
(`output: "export"` in `next.config.ts`) with `NEXT_PUBLIC_BASE_PATH=/<repo name>` and publishes
`out/` to Pages. Asset paths in code are written from the site root (`/textures/…`);
`lib/basePath.ts` adds the prefix (three.js loaders get it automatically). The list of real assets
is `public/asset-index.json`, generated by `scripts/asset-index.mjs` before `dev` and `build`,
so restart `npm run dev` after adding files to `/public`.
