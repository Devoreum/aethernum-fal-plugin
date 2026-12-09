# Tested prompts: platformer, top-down, isometric (pixel art)

All tested on fal, December 2026. `grid_4x4.png` comes from `sprite_sheet.py grid grid_4x4.png --cols 4 --rows 4 --cell 512x512` (2048×2048, 1:1). `character.png` is the approved side-view character picture (section A step 1).

Every prompt below ends with this line:

```
Remove all grid lines. Hard square pixels, zero anti-aliasing, zero text, zero drop shadows.
```

## Platformer tileset

`google/nano-banana-3/edit` with these settings:
- `image_urls`: `[grid_4x4.png, character.png]`
- `resolution`: `"2K"`
- `aspect_ratio`: `"1:1"`
- `background`: `"transparent"`
- `output_format`: `"png"`
- `thinking_level`: `"high"`

The call takes about 100 s.

```
Image 1 is a 4x4 grid of square cells. Image 2 shows the art style only: do NOT draw this character. Draw a pixel-art side-view PLATFORMER TILESET in exactly the same pixel art style, outline weight and palette family as image 2. One tile per grid cell; every tile fills its whole square cell edge to edge with no margins, so neighbouring tiles join seamlessly when placed next to each other in a game. Each tile is a 16x16-pixel tile scaled up. Row 1: grass-topped ground, left end / grass-topped ground, middle (repeats seamlessly left and right) / grass-topped ground, right end / a single small floating grass block. Row 2: dirt wall, left side / dirt fill (repeats seamlessly in every direction) / dirt wall, right side / dirt fill with a buried stone. Row 3: dirt bottom-left corner / dirt bottom edge / dirt bottom-right corner / a stone brick block. Row 4: wooden one-way platform, left end / wooden platform, middle / wooden platform, right end / a wooden crate. Above the grass, and outside the shapes of the ends, corners and platforms, leave the background empty.
```

**What it drew:** it ignored the cells and painted joined pieces:
- a 3×3 grass-and-dirt block
- one 3-wide platform
- a 1×3 column: dirt with a stone, stone bricks, a crate
- a small floating block

**Cutting it:**
1. Run `tiles` once without `--split` to number the pieces (`report.json` lists them).
2. Run it again with `--split`, e.g. `--split 1=3x3 --split 2=3x1 --split 3=1x3`.

## Top-down: the character, its walk, and the tileset

**Character** (about 15 s):
- `/edit`, `image_urls: [character.png]`
- `resolution`: `"1K"`
- `aspect_ratio`: `"1:1"`
- `background`: `"transparent"`
- `thinking_level`: `"medium"`

```
Redraw the exact character from image 1 (same fox, same orange colours, red scarf, brown backpack and green boots, same pixel art style) as a TOP-DOWN RPG game sprite: three-quarter top-down view, camera above and in front of the character, the character standing and facing DOWN toward the camera, full body, centred. Clean pixel art in a 48x48-pixel style scaled up with hard square pixels, bold 1px dark outline, flat 3-tone shading, zero anti-aliasing. Crisp silhouette edges, zero drop shadow, zero outer glow, zero text.
```

**4-direction walk** (about 2 min):
- `/edit`, `image_urls: [grid_4x4.png, topdown_character.png]`
- `resolution`: `"2K"`
- `aspect_ratio`: `"1:1"`
- `background`: `"transparent"`
- `thinking_level`: `"high"`

```
Image 1 is a 4x4 alignment grid. Image 2 is the character, seen from a three-quarter top-down RPG camera. Draw a 4-direction WALK sprite sheet of the exact character from image 2: same proportions, colours, outfit, pixel size and outline, same top-down camera. One frame per grid cell. Each ROW is one facing direction: row 1 facing DOWN (toward the camera, face visible), row 2 facing LEFT, row 3 facing RIGHT, row 4 facing UP (away from the camera, back and backpack visible). The 4 columns of each row are a walk cycle: 1 left foot forward, 2 passing (feet together, body slightly higher), 3 right foot forward, 4 passing. Arms swing opposite to the legs. Centre each frame in its cell at exactly the same scale, feet on the same line in every cell. Remove all grid lines. Same hard-pixel pixel art, zero anti-aliasing, crisp silhouette edges, zero drop shadow, zero outer glow, zero text.
```

Clean it with `clean --cols 4 --rows 4 --anims down,left,right,up --ref topdown_character.png --ref-height 32`.

**Tileset:** same settings as the platformer tileset. It took about 90 s.

```
Image 1 is a 4x4 grid of square cells. Image 2 shows the art style only: do NOT draw this character. Draw a pixel-art TOP-DOWN RPG TILESET (three-quarter top-down camera, ground seen from above) in exactly the same pixel art style and palette family as image 2. One tile per cell; every ground tile fills its whole square cell edge to edge with no margins and repeats seamlessly with copies of itself and with its neighbours. Each tile is a 16x16-pixel tile scaled up. Row 1: plain grass (seamless) / grass with small flowers (matches plain grass at every edge) / dirt path (seamless) / water (seamless). Row 2: dirt path with a grass border along its TOP edge / dirt path with a grass border along its BOTTOM edge / dirt path with a grass border along its LEFT edge / dirt path with a grass border along its RIGHT edge. Row 3: water with a grass shore along its TOP edge / along its BOTTOM edge / along its LEFT edge / along its RIGHT edge. Row 4, objects on an empty background, each standing at the bottom centre of its cell: a round leafy tree / a bush / a grey rock / a wooden treasure chest.
```

The tiles stayed in their cells, so cut with `tiles --grid 4x4 --tile 16`.

## Isometric: the character, its walk, and the tileset

**Character:** same settings as the top-down character.

```
Redraw the exact character from image 1 (same fox, same orange colours, red scarf, brown backpack and green boots, same pixel art style) as an ISOMETRIC game sprite: standard isometric camera looking down at about 30 degrees, ground grid lines running on 2:1 diagonals, the character standing and facing toward the bottom-right (south-east: toward the camera and to the right), full body, centred. Clean pixel art in a 48x48-pixel style scaled up with hard square pixels, bold 1px dark outline, flat 3-tone shading, zero anti-aliasing. Crisp silhouette edges, zero drop shadow, zero outer glow, zero text.
```

**4-direction walk:** same settings as the top-down walk.

```
Image 1 is a 4x4 alignment grid. Image 2 is the character, seen from an isometric camera. Draw a 4-direction isometric WALK sprite sheet of the exact character from image 2: same proportions, colours, outfit, pixel size, outline and isometric camera angle. One frame per grid cell. Each ROW is one diagonal facing direction: row 1 facing bottom-right (south-east, front visible), row 2 facing bottom-left (south-west, front visible), row 3 facing top-right (north-east, back and backpack visible), row 4 facing top-left (north-west, back and backpack visible). The 4 columns of each row are a walk cycle: 1 left foot forward, 2 passing (feet together, body slightly higher), 3 right foot forward, 4 passing. Arms swing opposite to the legs. Centre each frame in its cell at exactly the same scale, feet on the same line in every cell. Remove all grid lines. Same hard-pixel pixel art, zero anti-aliasing, crisp silhouette edges, zero drop shadow, zero outer glow, zero text.
```

Clean it with `clean --cols 4 --rows 4 --anims se,sw,ne,nw --ref iso_character.png --ref-height 32`.

**Tileset:** same settings as the platformer tileset. It took about 70 s.

```
Image 1 is a 4x4 grid of square cells. Image 2 shows the art style only: do NOT draw this character. Draw a pixel-art ISOMETRIC TILESET in exactly the same pixel art style and palette family as image 2. Standard 2:1 isometric projection: every floor tile is a diamond exactly twice as wide as it is tall, all tiles the same size; each diamond is as wide as its cell and its bottom corner touches the bottom of its cell. One item per cell, on an empty background. Row 1, flat floor tiles (diamond tops only): grass / dirt / water / stone paving. Row 2, full cubes one tile high, showing the top diamond and the left and right side faces: grass block (grass top, dirt sides) / dirt block / stone block / wooden crate. Row 3, objects standing on the centre of one tile: a round leafy tree / a bush / a grey rock / a short wooden fence piece. Row 4: stone stairs rising toward the top-right / a half-height grass block / a street lamp / a treasure chest. Each item stands on a footprint the size of one floor diamond.
```

Cut with `tiles --iso --tile 32`.
