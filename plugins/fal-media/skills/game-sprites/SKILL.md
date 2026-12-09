---
name: game-sprites
description: "Make game sprites with Nano Banana 3 on fal.ai. Animated sprite sheets: a character picture, then one sheet per action (run, jump, attack…), cleaned into game-ready frames with one pixel size and palette, plus an atlas for Phaser, PixiJS or Godot. Sprite stacking: fake-3D pixel-art vehicles, props and buildings you can turn, from a 4-view sheet. Layer splitting: a character cut into parts with joints for cutout (skeletal) animation, and a background split into parallax layers. Game views: platformer, top-down RPG and isometric tilesets cut into exact tiles, and 4-direction walk sheets. Use when the user wants sprites, a sprite sheet, character animation frames, pixel art game assets, a tileset, a platformer / top-down / isometric game's art, a rotatable / sprite-stacked object, a rigged cutout character, or parallax backgrounds."
---

# Game sprites with Nano Banana 3

A workflow tested on fal (`google/nano-banana-3`, `/edit` and `/layer-decomposition`, December 2026):

- **Animated sprite sheet** (a character that runs, jumps, attacks): section A.
- **Sprite stacking**, fake 3D you can turn (top-down vehicles, props, buildings): section B.
- **Layer splitting**: a character cut into parts that move on joints (no frames to generate), or a background split into parallax layers: section C.
- **Game views** (tilesets and 4-direction walks for platformer, top-down RPG and isometric games): section D.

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
- Layer splitting bills every returned layer as an image: 6 layers at 1K is about $0.25.
- One game view (a tileset, the character redrawn for the camera, a 4-direction walk) is about $0.21. All three views together are about $0.55.
- The extras that fix known problems: a dirt fill sheet or a props sheet at 1K is about $0.05; a path corner set or a guided walk at 2K is about $0.08–0.09.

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

## C. Layer splitting: cutout characters and parallax backgrounds

`google/nano-banana-3/layer-decomposition` cuts one picture into 3–6 layers on the same canvas and paints in what was hidden behind nearer layers. Settings:
- `layers`: one description per layer (overrides `num_layers`). Layer 0 is the filled-in background; then the parts back to front.
- `resolution`: `"1K"` (every layer is billed as an output image)
- `aspect_ratio`: the source picture's
- `thinking_level`: `"high"` (the default)

The call takes 1–2 minutes for 6 layers, and about 1 minute for 4.

**Gotcha: fal returns the layers in a different order than its docs say.** The docs say `layers[0]` is the background. In the tests, the parts came first, in the order you listed them, and the **background came last**. Find the background by checking which layer is opaque before using the result.

### A character cut into parts (cutout / skeletal animation)

1. **Put a transparent character on a flat background first.** Composite it onto plain light grey, so layer 0 has a background to fill.
2. **Call layer-decomposition** with 6 layers: the background, then the parts back to front. Name each part, and ask for the hidden part of each to be painted in. Tested descriptions for a side-view character:
   - `the plain flat light grey background with the whole fox removed`
   - `the fox tail on its own, complete, including the base of the tail that was hidden behind the body`
   - `the far leg with its green boot on its own, complete, including the top of the leg that was hidden behind the body`
   - `the body: torso, head, ears, red scarf and brown backpack, complete, including the parts that were hidden behind the near arm and near leg`
   - `the near leg with its green boot on its own, complete`
   - `the near arm on its own, complete`

   With this `prompt`:
   ```
   Split this pixel-art fox character into separate body parts for 2D cutout (skeletal) animation. Keep every part at its EXACT original pixel position and size (do not re-centre, enlarge or crop any layer). Paint in the parts hidden behind other parts, so each part can rotate at its joint without showing gaps. Keep the same hard-pixel pixel art style, zero anti-aliasing.
   ```
3. **Make the parts (free):**
   ```bash
   python3 sprite_sheet.py parts tail=t.png far_leg=fl.png body=b.png near_leg=nl.png near_arm=na.png --body body --out fox_parts/ --ref character.png
   ```
   - List the layers back to front, without the background.
   - For pixel art, it snaps every part to one shared pixel grid (`--pixel auto`), so they stay lined up. For painted art, use `--pixel off`.
   - It writes `<name>.png` for each part, all on the same canvas.
   - `rig.json` holds the draw order, plus a joint and a box for each part. A joint is where the part touches the body; the body's own joint is its hips.
   - `apart.png` shows the parts pulled apart with their joints, so you can check the cut.
   - In the test, all 5 parts came out clean, and the stacked parts matched the original outline exactly.
4. **Animate** by rotating each part about its joint, drawn in `order`: Godot Skeleton2D / Polygon2D, Spine, or plain code. For crisp pixel art, rotate at the native size and then scale up with nearest-neighbour.

Compared with sheets (section A): one generation covers every animation, and the character can never drift between them. The motion is stiffer, though: limbs swing and the body stays rigid.

### A background split into parallax layers

Tested on a painted 9:16 game background, with 4 layers:
- `the sky with its clouds and the warm sun glow, filled in all the way down to the bottom of the canvas with everything else removed`
- `the far sea with the distant rock islands, complete: continue the sea underneath the cliffs and the ground so the layer has no holes`
- `the rocky cliffs …, complete, including their bases that were hidden behind the ground`
- `the grassy foreground ground with the dirt path, stones and plants`

With this `prompt`:
```
Split this game background into depth layers for parallax scrolling. Keep every element at its EXACT original pixel position and size (do not re-centre, enlarge or crop any layer). Every layer must be complete: paint in what is hidden behind nearer layers, so the layers can slide sideways at different speeds without showing gaps. Keep the same painted style.
```

- **Result:** the stacked layers matched the original closely (average difference 3 of 255). The sea continued under the cliffs and ground, so no holes opened when the layers slid.
- **Use it:** draw the layers back to front, slightly larger than the screen (about 14%), and move each by the camera offset times its depth (sky 0.1, far 0.35, mid 0.7, front 1.0).

## D. Game views: platformer, top-down, isometric

The art for each kind of game, tested in pixel art. The full tested prompts are in `references/view-prompts.md`; reuse them, swapping in your own character and tiles.

All of them use a 4×4 grid picture made with `sprite_sheet.py grid grid_4x4.png --cols 4 --rows 4 --cell 512x512`. Settings:
- **Sheets** (tilesets and walks): `/edit` with `[grid_4x4.png, character]`, `resolution: "2K"`, `aspect_ratio: "1:1"`, `background: "transparent"`, `thinking_level: "high"`. Each takes 1–2 min.
- **Character redrawn for the camera:** `/edit` with `[character]`, `resolution: "1K"`, `thinking_level: "medium"`. About 15 s.
- **For a tileset,** pass the character only as a style reference and say `Image 2 shows the art style only: do NOT draw this character`. That keeps the tiles in the same pixel style and palette family.
- **Tile colours:** let `tiles` use the sheet's own colours (default 64). With the character as `--ref`, water turned green, because the character has no blue. 32 colours weren't enough for 16 different tiles either.

Every `tiles` run writes:
- `tileset.png`: a regular grid (8 per row, every cell the same size), so Tiled, LDtk and Godot's TileSet can use it directly
- `tiles.json`: where each tile sits in it
- `repeats.png`: each solid tile laid 3×3, to see patterns by eye
- `report.json` with `grid_when_repeated`: fills whose outer 2 px are darker or lighter than their inside (`rim` over 6). Such a fill shows a grid when it covers an area, even though its edges match.

### Platformer (side view)

- **Character:** use section A's run and jump sheets. For 16 px tiles, clean them at `--ref-height 32` (2 tiles tall).
- **Tileset:** the model ignores the grid for ground and paints joined pieces: a 3×3 grass-and-dirt block, a 3-wide one-way platform, a column of blocks, a small floating block. That is useful, because pieces cut from one chunk join exactly. Cut it in two runs:
  ```bash
  python3 sprite_sheet.py tiles tileset_sheet.png --out plat/ --tile 16                     # numbers the pieces (report.json)
  python3 sprite_sheet.py tiles tileset_sheet.png --out plat/ --tile 16 --split 1=3x3 --split 2=3x1 --split 3=1x3
  ```
  Pieces you don't split, like the floating block, keep their own shape at the same pixel size.
- **Don't use the chunk's middle as the fill.** The model lights the whole chunk as one object, with a lighter patch in the middle (brightness 77 against 61 around it). The middle tile is that patch, so a big dirt area shows a checkerboard (`rim` −10.9, flagged in `grid_when_repeated`).
- **Make the fill separately.** One `/edit` call at 1K with a 2×2 grid gives four fill variants. Tested prompt in `references/view-prompts.md`. What made it work:
  - **Reference:** a crop of the flat dark dirt from the chunk's edge (`crop` it from the sheet), not the chunk.
  - **Colours:** the dirt's hex codes, read from that crop.
  - **Wording:** each tile is "a texture swatch cut out of a large, flat dirt wall, NOT a block, mound or clump".
- **Results:**
  - **Passing the whole tileset as reference failed:** the model copied its lit chunk and drew four mounds.
  - **With the swatch reference:** all four repeat both ways with rim 0 to −1.6, and their colour matches the chunk's wall dirt within 3/765, so they join the grass and wall tiles. Mix them at random in the level.

### Top-down RPG

- **Character:** the redraw gave the same fox facing the camera.
- **Walk:** the 4-direction sheet (rows down, left, right, up; 4 frames each) keeps him the same in every row, with the face or the back and backpack correctly shown. Left and right walk well.
- **Fix the "down" and "up" rows with a pose guide.**
  - **The problem:** Nano Banana 3 draws a character walking toward or away from the camera as four near-identical standing poses. Measured on the boots, the "down" row moved 2.5 px over the loop against 8.2 px for left and right.
  - **What didn't work:** describing each front pose in the prompt ("left boot lifted 3 pixels, knee bent…"). It made no difference, and that attempt also came back on an opaque grey background.
  - **What works:** showing the poses. `stepguide` builds a rough pose sheet from your cleaned walk, then you ask the model to redraw it cleanly:
    ```bash
    python3 sprite_sheet.py stepguide walk_clean/ --sheet walk.png --rows down,up --out guide.png
    ```
    In the guide's down and up rows, one foot is lifted in frame 1, both feet are planted in frame 2, the other foot is lifted in frame 3, and both are planted in frame 4. The other rows are copied as they are.
  - **The redraw:** `/edit` with `[guide.png, character]`, 2K. Tested prompt in `references/view-prompts.md`; it asks for a plain transparent background in so many words.
  - **Result:** the boots alternate 2 px each way in "down" (lift range 4, was 2) and 3 px in "up" (range 5, was 2). The side rows are unchanged.
- **Cleaning the walk:** `clean --anims down,left,right,up` names the frames `down_0…up_3` and lists them in `meta.animations`.
  - Phaser: `this.anims.create({ key: "down", frames: this.anims.generateFrameNames("fox", { prefix: "down_", start: 0, end: 3 }), frameRate: 8, repeat: -1 })`
  - Godot: one SpriteFrames animation per row.
- **Tileset:** the tiles stay in their cells, so cut with `tiles --grid 4x4 --tile 16`.
  - Grass, flowers, path and water repeat smoothly.
  - Path borders and shores repeat along their edge, so straight paths and shorelines work.
  - That sheet has no corner pieces. **Add a path corner set:** one 2K call with `[grid_4x4.png, tileset sheet]`. Tested prompt in `references/view-prompts.md`.
    - **Layout:** rows 1–3 × columns 1–3 are one joined 3×3 path patch on grass (4 rounded outer corners, 4 edges, a flat fill). Column 4 is the 4 inner corners. Row 4 is grass, flowers and plain path.
    - **Result:** all 16 pieces came out right, and the fill is flat (rim −0.1). Cut it with `tiles --grid 4x4 --tile 16`.
  - **Place them with the 8-neighbour rule.** Paths must be at least 2 tiles wide. For each path cell:
    - no path above and to the left → outer top-left (likewise for the other 3 corners)
    - else no path on one side → that side's edge
    - else no path on one diagonal → that diagonal's inner corner
    - else → fill

    Pond corners work the same way with "water" for "path" and "shore" for "grass border" (not run).
- **Make props in their own sheet.** Drawn inside a 16 px tile cell, a tree comes out 14 px tall, smaller than the 32 px character.
  - **How:** a separate 1K sheet with a 2×2 grid, where each cell is said to be 48×48 px (3×3 tiles). Pass the tileset sheet for style and the character for scale, and give each prop's size in pixels next to the character's 32 px.
  - **Result:** a round tree 38×44, a pine 30×44, a bush 26×19 and a boulder 26×20 art px.
  - **Cutting:** `tiles props.png --out props/ --period 10.67`, where the period is 1024 px ÷ 96 art px. Each prop keeps its own size. Without `--period`, `tiles` refuses rather than squashing props into squares.
  - **In the game:** stand each prop on its cell's bottom centre and block only its trunk cell.

### Isometric

- **Character:** the redraw gave the same fox facing south-east.
- **Walk:** the sheet (rows south-east, south-west, north-east, north-west) shows the front for the two lower directions and the back with the backpack for the two upper ones. All four rows walk well. Clean with `--anims se,sw,ne,nw`.
- **Tileset:** every item came out clean, one per cell: floor diamonds, cubes, stairs, a half block, props.
  - **The diamonds were 1.91:1, not 2:1.** `tiles --iso --tile 32` scales every item to 32 px wide and snaps flat floor tiles to an exact 32×16 diamond.
  - Cubes come out 32×34.
  - **Props came with their own floor diamond** (a tree on grass, a rock on dirt). Draw them instead of that cell's floor tile.
- **Drawing the map:**
  - Screen position of cell (x, y): `sx = (x − y) · 16`, `sy = (x + y) · 8`.
  - Draw every floor tile first.
  - Then draw objects and characters sorted by `x + y`.
  - Put each item's bottom corner on its cell's bottom corner.

