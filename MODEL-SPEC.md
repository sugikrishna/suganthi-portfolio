# 3D avatar: how to make the `.glb`

The 3D version of the site loads one file: **`public/models/avatar.glb`**.
Follow the steps below, then put the file there.

## Step 1: Image → 3D model

Use an image-to-3D service: Meshy (meshy.ai), Tripo (tripo3d.ai) or Hunyuan3D.

- **Input image:** the front-facing, full-body picture (standing, phone in hand). It shows the whole outfit and both feet.
  - If the service accepts several views, also add the walking-away image as a back view.
- **Settings:**
  - **Texture:** on, at the highest resolution offered.
  - **PBR:** on, if offered.
  - **A-pose / T-pose:** turn on any "A-pose" or "T-pose" option. This makes rigging in Step 2 much cleaner.
  - **Polycount:** about 30–60k triangles. Higher counts slow the site, especially on phones.
- **Check before you download:**
  - Look closely at the face, glasses and hands. These are where image-to-3D usually struggles.
  - Regenerate if the face doesn't look like the character.
- **Download format:** FBX (best for Mixamo) or GLB.

## Step 2: Rig and animate (Mixamo, free)

1. Go to mixamo.com, sign in with a free Adobe account, and click **Upload Character**. Upload the FBX.
2. **Place the markers:** chin, wrists, elbows, knees and groin. Use **Standard Skeleton**, with **Skeleton LOD: 65 joints** so the fingers are rigged.
3. Find and download these animations. Use these settings for every download:
   - **Format:** FBX Binary
   - **Skin:** "With Skin" for the first one only, "Without Skin" for the rest
   - **Frame rate:** 30
   - **Keyframe reduction:** none

   | Name it in Blender | Search on Mixamo for | Mixamo option |
   | --- | --- | --- |
   | `Idle` | "Happy Idle" or "Breathing Idle" | — |
   | `Walk` | "Walking" (toward the camera) | **In Place: on** |
   | `Wave` | "Waving" (one hand, friendly) | — |
   | `WalkAway` | "Walking" (the same clip; the site turns the character) | **In Place: on** |
   | `Sit` | "Stand To Sit" | — |
   | `Type` | "Typing" (seated) | — |

   "In Place" matters: the site moves the character itself, which keeps the feet from sliding.

## Step 3: Combine into one `.glb` (Blender, free)

1. Import the "With Skin" FBX (**File → Import → FBX**).
2. Import each "Without Skin" FBX.
3. In the **Action Editor**, rename each action to exactly the names in the table above (`Idle`, `Walk`, `Wave`, `WalkAway`, `Sit`, `Type`).
4. Delete the extra armatures that came in with the "Without Skin" files.
5. Check the scale: the character should be about **1.6–1.75 m** tall, with the feet at **0**, facing **−Y** in Blender (the front view).
6. Export with **File → Export → glTF 2.0**:
   - **Format:** glTF Binary (`.glb`)
   - **Include:** Selected objects off (export everything)
   - **Animation:** on, with **Group by NLA Track** off, so every action is exported
   - **Compression:** on (Draco). Keep the file under ~15 MB.

## Optional extras

The site uses these if present and works without them:

- **Blink shape key:** `blink` (or `eyeBlink_L` / `eyeBlink_R`). Add it in Blender with Shape Keys, closing the eyelids. Without it, the character doesn't blink.
- **Smile shape key:** `smile`.
- **Eye bones:** `LeftEye` / `RightEye` (or `mixamorig:LeftEye` / `mixamorig:RightEye`). These let the eyes follow the mouse. Without them, the head turns slightly instead.

## Where to put it

```
portfolio/public/models/avatar.glb
```

That's all. Once the file is there, tell me and I'll build the character work around it.
