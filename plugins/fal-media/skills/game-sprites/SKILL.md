---
name: game-sprites
description: "Make game sprites with Nano Banana 3 on fal.ai. Animated sprite sheets: a character picture, then one sheet per action (run, jump, attack…), cleaned into game-ready frames with one pixel size and palette, plus an atlas for Phaser, PixiJS or Godot. Sprite stacking: fake-3D pixel-art vehicles, props and buildings you can turn, from a 4-view sheet. Use when the user wants sprites, a sprite sheet, character animation frames, pixel art game assets, or a rotatable / sprite-stacked object."
---

# Game sprites with Nano Banana 3

A workflow tested on fal (`google/nano-banana-3` and `/edit`, December 2026). Two kinds of sprite:

- **Animated sprite sheet** (a character that runs, jumps, attacks): section A.
- **Sprite stacking**, fake 3D you can turn (top-down vehicles, props, buildings): section B.

Run fal calls with the plugin's script, as in the `nano-banana-3` skill (its guide has the cost table and every field):

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" run <endpoint> --input @input.json --out <dir>
```

The cleaner is `${CLAUDE_PLUGIN_ROOT}/skills/game-sprites/scripts/sprite_sheet.py`. It needs Python 3 with Pillow and NumPy (`pip install pillow numpy`). It is free and runs locally.

**Cost:** tell the user before spending. These are estimates from fal's token prices:
- A character picture at 1K is about $0.045.
- A 2K sheet with `thinking_level: "high"` is about $0.07–0.09.
- One character with three actions is about $0.30.
- A 4-view sheet for stacking is about $0.07.

Save every result so nothing is paid for twice.

## A. Animated sprite sheets

### 1. The character picture (one call, then get it approved)

`google/nano-banana-3` with these settings:
- `resolution`: `"1K"`
- `aspect_ratio`: `"1:1"`
- `background`: `"transparent"`
- `output_format`: `"png"`
- `thinking_level`: `"medium"`

The call takes about 15–20 s.

```
2D side-scroller game character sprite: [CHARACTER], standing in a neutral idle pose, full body, facing right, pure side view. [STYLE]. Crisp silhouette edges, zero drop shadow, zero outer glow.
```

- **Pixel art `[STYLE]`:** `Clean pixel art in a 64x64-pixel style scaled up with hard square pixels, bold 1px dark outline, flat 3-tone hue-shifted shading, limited 16-colour palette, zero anti-aliasing`.
- **Painted `[STYLE]`:** e.g. `Hand-painted cartoon style with clean dark outlines and soft cel shading, like a modern indie game`.
- Change "side view" for the game's camera, e.g. top-down or isometric.
- Don't describe a background; transparency needs none.
- Show the picture to the user and get it approved before any sheet: every sheet copies it.

### 2. The grid picture (free)

```bash
python3 sprite_sheet.py grid grid_3x2.png --cols 3 --rows 2 --cell 512x512   # 3:2
python3 sprite_sheet.py grid grid_4x2.png --cols 4 --rows 2 --cell 480x540   # 16:9
```

The grid's shape must be one of Nano Banana 3's aspect ratios; the script prints it.

### 3. One sheet per action (one call each)

`google/nano-banana-3/edit` with these settings:
- `image_urls`: `[grid, character]` (local paths are uploaded)
- `resolution`: `"2K"`
- `aspect_ratio`: the grid's
- `background`: `"transparent"`
- `output_format`: `"png"`
- `thinking_level`: `"high"`

The call takes 1–2 minutes. This is the tested prompt; write one line per frame:

```
Image 1 is a 3x2 alignment grid. Image 2 is the character. Draw a 6-frame side-view JUMP sprite sheet of the exact character from image 2: same proportions, colours, outfit, pixel size and outline. The character faces right in every frame. One frame per grid cell, reading order left to right, top to bottom, every frame a different pose: 1 anticipation crouch, knees bent, arms back. 2 take-off, legs extending, arms swinging up. 3 rising, legs tucked, scarf and tail trailing down. 4 apex, body stretched, arms out. 5 falling, legs reaching down, scarf and tail lifted up. 6 landing crouch, knees bent, arms forward. Centre each frame in its cell at exactly the same scale on one shared ground line. Remove all grid lines. Same hard-pixel pixel art, zero anti-aliasing, crisp silhouette edges, zero drop shadow, zero outer glow, zero text.
```

For painted art:
- Write `same proportions, colours, outfit, line weight and shading style`.
- Drop `Same hard-pixel pixel art, zero anti-aliasing`.

What to expect, from the tests:

- **Spell out every frame's pose.** A bare "run cycle" gave a stiff walk with only 3 distinct poses. With poses written out, the run had a real flight phase and a flowing scarf.
- **Plan 4–6 frames per action.** Asked for 8, it drew 4 poses twice. For a side-view run loop that looks fine.
- **One character picture keeps the character the same** across actions (run, jump).
- **It ignores** instructions like "draw the far-side legs one shade darker".
- **Pixel density changes from sheet to sheet** (10–14 screen px per art pixel in the tests), and every sheet has 1,000+ colours. The cleaner fixes both.

### 4. Clean (free)

```bash
python3 sprite_sheet.py clean run.png  --cols 3 --rows 2 --out run/  --ref character.png --ref-height 48
python3 sprite_sheet.py clean jump.png --cols 3 --rows 2 --out jump/ --ref character.png --ref-height 48 --fps 8
python3 sprite_sheet.py clean otter_run.png --cols 4 --rows 2 --out otter_run/ --pixel off --max-height 192
```

- **Pixel art: always pass the same `--ref` and `--ref-height`** for every sheet of a character.
  - Every animation comes out at one pixel density, with the character H art pixels tall (pick what the game needs: 32, 48, 64…).
  - Every animation also gets one palette taken from the character picture, so small parts like boots and eyes keep their colour.
- **Painted art:** `--pixel off`, optionally `--max-height`.
- **Output:**
  - `frames/NN.png`
  - `strip.png`: every frame in one row, all the same size
  - `strip_x4.png`: zoomed
  - `preview.gif`
  - `report.json`
  - `atlas.json`, in TexturePacker "JSON array" format:
    - Phaser: `this.load.atlas(key, "strip.png", "atlas.json")`
    - PixiJS: `Assets.load("atlas.json")`
    - Godot: give `strip.png` to an AnimatedSprite2D's SpriteFrames, or set `hframes` to the frame count.
    - `meta` adds `fps`, `frame_size` and the pivot at the feet.
- **Before handing over:**
  - Read `report.json`. Anything in `empty_cells` means the model left a cell empty, so regenerate. More `blobs` than cells is fine: specks join the nearest sprite.
  - Look at `strip_x4.png`: same character, different poses, feet on one line.

## B. Sprite stacking: fake 3D you can turn

For top-down or angled-camera games. Carving uses the MIT [`sprite-stacking`](https://github.com/danielwh2/sprite-stacking) skill by Daniel White. Install it with `npx skills add danielwh2/sprite-stacking`, or clone the repo; it needs Python 3, Pillow and NumPy too.

### 1. The 4-view sheet (one call)

`google/nano-banana-3` with these settings:
- `prompt`: the sprite-stacking skill's step 1a prompt, word for word, with `[SUBJECT]` swapped
- `aspect_ratio`: `"4:1"` (the views sit in one row)
- `resolution`: `"2K"`
- `thinking_level`: `"high"`
- `background`: `"opaque"` (its slicer removes the flat background itself)
- `output_format`: `"png"`

The call takes 25–35 s. In the tests, both a van and a round tower came back orthographic, in the right orientation, with matching proportions.

### 2. Carve and check (free)

```bash
python3 <sprite-stacking>/scripts/views_to_slices.py views.png slices.png --slices 36 --preview check.png --html viewer.html
```

- **Slice count:** Nano Banana 3 draws fine detail, so give it slices.
  - Vehicles: 36.
  - Buildings, towers and anything tall: 64–72. At 36 a tower carved into a blob; at 72 it read well.
- **Round things** (towers, pots, trees): add `--round`.
- **Anything that isn't a vehicle:** add `--top-nose down`.
- **Check before using:** look at `check.png` (8 angles) first. `viewer.html` turns the object and exports a 16-direction sheet.
