#!/usr/bin/env python3
"""Sprite sheets for games, made with Nano Banana 3: a grid picture to guide the model,
and a cleaner that turns the sheet it returns into game-ready frames.

  sprite_sheet.py grid  --cols C --rows R --cell WxH OUT.png
  sprite_sheet.py clean SHEET.png --cols C --rows R --out DIR [options]
  sprite_sheet.py parts NAME=LAYER.png ... --body NAME --out DIR [--pixel auto|N|off] [--ref CHAR.png]
  sprite_sheet.py tiles SHEET.png --out DIR [--grid CxR | --split K=CxR ... | --iso] [--tile N|auto] [--period P]
  sprite_sheet.py stepguide CLEAN_DIR --sheet SHEET.png --rows down,up --out GUIDE.png

grid: thin grey lines on white, C x R cells of W x H px. Pick cells so the whole grid has one
of Nano Banana 3's aspect ratios (3x2 of 512x512 = 3:2, 4x2 of 480x540 = 16:9, 2x2 = 1:1,
4x1 of 512x512 = 4:1) and pass that ratio as aspect_ratio.

clean options:
  --ref CHAR.png       the character picture the sheet was made from: its colours become the palette
  --ref-height H       with --ref: rebuild every sheet at one pixel density, so the character in
                       CHAR.png is H art pixels tall (Nano Banana 3 draws each sheet at its own density)
  --pixel auto|N|off   pixel art: snap to the fake-pixel grid (auto-detected, or N screen px per
                       art pixel); off = painted or cartoon art, keep full resolution
  --max-height N       with --pixel off: shrink frames so the tallest is N px
  --colours N          palette size for pixel art (default 24; 0 = keep every colour)
  --anims A,B,…        one animation per ROW of the sheet (e.g. down,left,right,up for a
                       4-direction walk): frames are named A_0, A_1, … and listed in meta.animations
  --fps F --scale S    preview speed and zoom

clean writes: frames/NN.png, strip.png (every frame in one row, all the same size),
strip_xS.png (zoomed), atlas.json (TexturePacker "JSON array": Phaser load.atlas, PixiJS
Assets.load; meta adds fps, frame_size and a pivot at the feet), preview.gif, report.json.

How clean works: each sprite is found as a blob (a sprite crossing a cell line stays whole)
and goes to the grid cell holding its centre; small specks join the nearest sprite; a flat
background is keyed out if the sheet has no transparency; one colour is sampled per art pixel;
one palette for every frame; alpha snapped to 0/255 for pixel art; frames share one ground
line and are lined up on the centre of the upper body, so swinging legs and tails don't make
the sprite jitter.

parts: character parts from google/nano-banana-3/layer-decomposition, listed back to front
(e.g. tail=… far_leg=… body=… near_leg=… near_arm=…; leave out the background layer). Keeps
every part on the shared canvas so they stay lined up, snaps pixel art to one grid for all parts
(--pixel auto finds it), one palette, and finds each part's joint: where it touches the --body
part, the contact pixels closest to the body's centre. Writes DIR/<name>.png, rig.json (canvas
size, draw order, joint and box per part; the body's joint is its hips) and apart.png (the parts
pulled apart, to check the cut). Rotate each part about its joint to animate it.

tiles: a tileset sheet into exact pixel-art tiles of N x N art pixels (--tile auto picks N from
the sheet's pixel grid). Three ways to cut:
  --grid CxR      cut along the sheet's grid cells (top-down tilesets: Nano Banana 3 keeps the
                  cells there). Empty cells are skipped.
  (default)       each separate piece is one object, numbered in reading order (report.json
                  lists them with their boxes); --split K=CxR cuts object K's box into C x R
                  tiles (platformer sheets: the model paints the ground as one chunk, e.g. 3x3,
                  so its tiles join exactly). Pieces you don't split (props, a floating block) keep their
                  own shape at the sheet's art-pixel size: from the split tiles, or --period P
                  (screen px per art pixel, e.g. 1024 px / 64 art px = 16) for a props-only sheet.
  --iso           each piece is one isometric item: scaled to N art px wide; flat floor tiles
                  (about 2:1) are snapped to an exact N x N/2 diamond.
Writes tiles/NN.png, tileset.png (8 tiles per row, bottom-aligned), tiles.json (each tile's
source box, size and place in tileset.png), repeats.png (every solid tile laid 3 x 3) and
report.json: for every solid tile, how well it repeats next to a copy of itself across (x) and
down (y) (a fill should repeat both ways, an edge tile only along its edge), and its rim: how
much darker or lighter its outer 2 px are than its inside. grid_when_repeated lists fills with
a rim over 6: cut from a chunk the model lit as one object, they show a grid when tiled.

stepguide: a pose guide for front and back walks. Nano Banana 3 draws a character walking toward
or away from the camera as 4 near-identical standing poses, whatever the prompt says. This takes a
cleaned walk (CLEAN_DIR from clean --anims) and the sheet it came from, and replaces the named
rows with rough frames made from that row's first frame: one foot lifted (frame 1), both planted
and the body 1 px higher (2), the other foot lifted (3), planted again (4). Feet are found by shape
(the lowest part of the sprite, split left/right). Other rows are copied from SHEET as they are.
Pass GUIDE.png to google/nano-banana-3/edit with the character and ask it to redraw the guide
cleanly, keeping every pose (see the skill); then clean the result as usual.

Needs Python 3 with Pillow and NumPy (pip install pillow numpy).
"""
import argparse, json, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ALPHA_MIN = 16
RIM_LIMIT = 6.0  # |rim - inside| brightness above this shows as a grid when a fill tile repeats  # Nano Banana 3 leaves alpha 1-15 specks in "empty" areas: treat as empty


def load_rgba(path, key_background=True):
    """RGBA array with near-empty pixels cleared. A sheet with no transparency has its flat background
    keyed out, unless key_background is False (grid tilesets, whose tiles fill their cells edge to edge)."""
    im = np.array(Image.open(path).convert("RGBA"))
    if key_background and (im[..., 3] < 250).mean() < 0.01:  # no real transparency: key out the flat background,
        border = np.concatenate([im[0], im[-1], im[:, 0], im[:, -1]])[:, :3].astype(int)  # but only
        bg = np.median(border, 0)                    # where it connects to the edge, so white parts
        near = np.abs(im[..., :3].astype(int) - bg).sum(-1) <= 40   # inside a sprite stay
        k = 4
        lab, _ = label(near[::k, ::k])
        edge_ids = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
        outside = np.isin(lab, edge_ids[edge_ids > 0])
        outside = np.kron(outside, np.ones((k, k), bool))[: im.shape[0], : im.shape[1]]
        im[..., 3] = np.where(near & outside, 0, 255).astype(np.uint8)
    im[im[..., 3] < ALPHA_MIN] = 0
    return im


def label(mask):
    """4-connected components; returns (labels, count)."""
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    n = 0
    for y0, x0 in zip(*np.nonzero(mask)):
        if lab[y0, x0]:
            continue
        n += 1
        stack = [(y0, x0)]
        lab[y0, x0] = n
        while stack:
            y, x = stack.pop()
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < h and 0 <= xx < w and mask[yy, xx] and not lab[yy, xx]:
                    lab[yy, xx] = n
                    stack.append((yy, xx))
    return lab, n


def find_frames(im, cols, rows):
    H, W = im.shape[:2]
    mask = im[..., 3] > 0
    k = 4  # label a quarter-size mask: fast, and joins pixels a few px apart
    small = np.zeros(((H + k - 1) // k, (W + k - 1) // k), bool)
    for dy in range(k):
        for dx in range(k):
            part = mask[dy::k, dx::k]
            small[: part.shape[0], : part.shape[1]] |= part
    lab, n = label(small)
    if n == 0:
        raise SystemExit("no sprites found: the sheet is empty after removing the background")
    sizes = np.bincount(lab.ravel())
    big = [i for i in range(1, n + 1) if sizes[i] >= 0.02 * sizes[1:].max()]
    cw, ch = W / cols, H / rows
    owner = np.zeros(n + 1, np.int32)
    cent = {}
    for i in range(1, n + 1):
        ys, xs = np.nonzero(lab == i)
        cent[i] = (xs.mean() * k, ys.mean() * k)
    for i in big:
        cx, cy = cent[i]
        owner[i] = min(int(cy // ch), rows - 1) * cols + min(int(cx // cw), cols - 1) + 1
    for i in range(1, n + 1):  # small specks (a detached tail tip, a spark) join the nearest sprite
        if not owner[i]:
            j = min(big, key=lambda b: (cent[b][0] - cent[i][0]) ** 2 + (cent[b][1] - cent[i][1]) ** 2)
            owner[i] = owner[j]
    full = np.kron(owner[lab], np.ones((k, k), np.int32))[:H, :W]
    frames, boxes = [], []
    for c in range(cols * rows):
        m = (full == c + 1) & mask
        if not m.any():
            frames.append(None)
            boxes.append(None)
            continue
        ys, xs = np.nonzero(m)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        crop = im[y0:y1, x0:x1].copy()
        crop[~m[y0:y1, x0:x1]] = 0
        frames.append(crop)
        boxes.append([int(x0), int(y0), int(x1 - x0), int(y1 - y0)])
    return frames, boxes, int(n)


def edges(rgb, mask, axis):
    a = rgb.astype(np.int32)
    if axis == 0:
        d, m = np.abs(a[:, 1:] - a[:, :-1]).sum(-1), mask[:, 1:] | mask[:, :-1]
        return np.nonzero((d > 60) & m)[1] + 1
    d, m = np.abs(a[1:] - a[:-1]).sum(-1), mask[1:] | mask[:-1]
    return np.nonzero((d > 60) & m)[0] + 1


def period_and_phase(pos, lo, hi, step=0.05):
    """Colour edges of fake pixel art sit on a grid: find its period and offset."""
    if len(pos) < 30:
        return None, 0.0, 0.0
    pos = pos.astype(np.float64)
    best = []
    for p in np.arange(lo, hi + 1e-9, step):
        ang = 2 * math.pi * pos / p
        c, s = np.cos(ang).mean(), np.sin(ang).mean()
        best.append((p, math.hypot(c, s), math.atan2(s, c)))
    top = max(b[1] for b in best)
    p, r, ph = max((b for b in best if b[1] >= 0.85 * top), key=lambda b: b[0])  # p/2, p/3 score as high as p
    return p, (ph / (2 * math.pi) * p) % p, r


def sample_blocks(rgba, p, ox, oy):
    """One colour per p x p block: the most common colour in the block's middle."""
    h, w = rgba.shape[:2]
    xs = np.arange(ox % p - p, w + p, p)
    ys = np.arange(oy % p - p, h + p, p)
    out = np.zeros((len(ys) - 1, len(xs) - 1, 4), np.uint8)
    inset = p * 0.2
    for j in range(len(ys) - 1):
        y0, y1 = max(int(round(ys[j] + inset)), 0), min(int(round(ys[j + 1] - inset)), h)
        if y1 <= y0:
            continue
        for i in range(len(xs) - 1):
            x0, x1 = max(int(round(xs[i] + inset)), 0), min(int(round(xs[i + 1] - inset)), w)
            if x1 <= x0:
                continue
            blk = rgba[y0:y1, x0:x1].reshape(-1, 4)
            opaque = blk[blk[:, 3] >= 128]
            if len(opaque) * 2 < len(blk):
                continue
            q = opaque[:, :3] // 4
            cols, counts = np.unique(q, axis=0, return_counts=True)
            sel = opaque[(q == cols[counts.argmax()]).all(1)][:, :3]
            out[j, i, :3] = np.median(sel, 0)
            out[j, i, 3] = 255
    ys_, xs_ = np.nonzero(out[..., 3])
    if not len(ys_):
        return out[:1, :1]
    return out[ys_.min() : ys_.max() + 1, xs_.min() : xs_.max() + 1]


def make_palette(colours_src, n):
    _, first = np.unique(colours_src // 8, axis=0, return_index=True)  # each distinct colour counts once,
    distinct = colours_src[first]                                     # so boots and eyes keep their colour
    q = Image.fromarray(distinct.reshape(1, -1, 3).astype(np.uint8), "RGB").quantize(colors=n, method=Image.Quantize.MEDIANCUT)
    return np.array(q.getpalette()[: n * 3]).reshape(-1, 3)


def apply_palette(f, pal):
    rgb = f[..., :3].reshape(-1, 1, 3).astype(np.int32)
    idx = ((rgb - pal[None]) ** 2).sum(-1).argmin(1)
    out = np.dstack([pal[idx].reshape(f.shape[0], f.shape[1], 3).astype(np.uint8), f[..., 3]])
    out[f[..., 3] == 0] = 0
    return out


def grid(a):
    cw, ch = (int(v) for v in a.cell.lower().split("x"))
    w, h = a.cols * cw, a.rows * ch
    im = Image.new("RGB", (w, h), "white")
    d = ImageDraw.Draw(im)
    for c in range(a.cols + 1):
        x = min(c * cw, w - 1)
        d.line([(x, 0), (x, h)], fill=(150, 150, 150), width=4)
    for r in range(a.rows + 1):
        y = min(r * ch, h - 1)
        d.line([(0, y), (w, y)], fill=(150, 150, 150), width=4)
    im.save(a.out)
    g = math.gcd(w, h)
    print(json.dumps({"grid": a.out, "size": [w, h], "ratio": f"{w // g}:{h // g}"}))


def clean(a):
    out = Path(a.out)
    (out / "frames").mkdir(parents=True, exist_ok=True)
    for old in (out / "frames").glob("*.png"):
        old.unlink()

    im = load_rgba(a.sheet)
    frames, boxes, blobs = find_frames(im, a.cols, a.rows)
    report = {"sheet": a.sheet, "size": [im.shape[1], im.shape[0]], "blobs": blobs, "cells": a.cols * a.rows,
              "empty_cells": [i for i, f in enumerate(frames) if f is None], "boxes": boxes}
    live = [f for f in frames if f is not None]
    pixel = a.pixel != "off"

    if pixel:
        ref = load_rgba(a.ref) if a.ref else None
        if a.ref_height:
            # same density for every sheet: scale by sprite area relative to the reference character
            ry = np.nonzero(ref[..., 3] >= 128)[0]
            p_ref = (ry.max() - ry.min() + 1) / a.ref_height
            s_ref = math.sqrt((ref[..., 3] >= 128).sum())
            s_sheet = float(np.median([math.sqrt((f[..., 3] >= 128).sum()) for f in live]))
            p = p_ref * s_sheet / s_ref
            report["pixel"] = {"mode": "ref-height", "period": round(p, 2), "ref_height": a.ref_height}
        elif a.pixel == "auto":
            pos = np.concatenate([edges(f[..., :3], f[..., 3] >= 128, 0) for f in live])
            p, _, r = period_and_phase(pos, 3.0, 48.0)
            if p is None:
                raise SystemExit("could not find a pixel grid: pass --pixel N, or --pixel off for painted art")
            report["pixel"] = {"mode": "auto", "period": round(p, 2), "grid_strength": round(r, 3)}
            if r < 0.5:
                report["warning"] = "weak pixel grid: the art may not be pixel art (try --pixel off) or pass --pixel N"
        else:
            p = float(a.pixel)
            report["pixel"] = {"mode": "fixed", "period": p}
        natives = []
        for f in frames:
            if f is None:
                natives.append(None)
                continue
            m = f[..., 3] >= 128
            _, ox, _ = period_and_phase(edges(f[..., :3], m, 0), p, p, 1)
            _, oy, _ = period_and_phase(edges(f[..., :3], m, 1), p, p, 1)
            natives.append(sample_blocks(f, p, ox, oy))
        if a.colours:
            src = ref[ref[..., 3] >= 128][:, :3] if ref is not None else np.concatenate([n[n[..., 3] == 255][:, :3] for n in natives if n is not None])
            pal = make_palette(src, a.colours)
            natives = [apply_palette(n, pal) if n is not None else None for n in natives]
            report["palette"] = len(pal)
        frames = natives
    elif a.max_height:
        tallest = max(f.shape[0] for f in live)
        if tallest > a.max_height:
            s = a.max_height / tallest
            frames = [None if f is None else np.array(Image.fromarray(f, "RGBA").resize((max(1, round(f.shape[1] * s)), max(1, round(f.shape[0] * s))), Image.LANCZOS)) for f in frames]

    # align: one ground line (lowest opaque row), one x (centre of the upper 45% of the body)
    info = []
    for f in frames:
        if f is None:
            info.append(None)
            continue
        ys, xs = np.nonzero(f[..., 3] >= 128)
        top, bot = ys.min(), ys.max()
        upper = ys <= top + 0.45 * (bot - top)
        info.append({"ax": float(xs[upper].mean()), "base": int(bot), "top": int(top)})
    pad = 1
    left = max(i["ax"] for i in info if i)
    right = max(f.shape[1] - i["ax"] for f, i in zip(frames, info) if i)
    FW = int(math.ceil(left + right)) + 2 * pad
    FH = max(i["base"] + 1 for i in info if i) + pad
    cells = []
    for f, i in zip(frames, info):
        canvas = np.zeros((FH, FW, 4), np.uint8)
        if f is not None:
            dx = int(round(left - i["ax"])) + pad
            dy = (FH - pad) - (i["base"] + 1)
            hh, ww = f.shape[:2]
            ys0, xs0 = max(dy, 0), max(dx, 0)
            ye, xe = min(dy + hh, FH), min(dx + ww, FW)
            canvas[ys0:ye, xs0:xe] = f[ys0 - dy : ye - dy, xs0 - dx : xe - dx]
        cells.append(canvas)
    for c, cell in enumerate(cells):
        Image.fromarray(cell, "RGBA").save(out / "frames" / f"{c:02d}.png")
    strip = Image.fromarray(np.concatenate(cells, 1), "RGBA")
    strip.save(out / "strip.png")
    S = a.scale if pixel else 1
    strip.resize((strip.width * S, strip.height * S), Image.NEAREST).save(out / f"strip_x{S}.png")
    pivot = {"x": round((left + pad) / FW, 4), "y": round((FH - pad) / FH, 4)}
    names = [f"{c:02d}" for c in range(len(cells))]
    animations = None
    if a.anims:
        rows_named = [n.strip() for n in a.anims.split(",") if n.strip()]
        if len(rows_named) != a.rows:
            raise SystemExit(f"--anims names {len(rows_named)} animations but the sheet has {a.rows} rows")
        names = [f"{rows_named[c // a.cols]}_{c % a.cols}" for c in range(len(cells))]
        animations = {n: [f"{n}_{i}" for i in range(a.cols) if frames[r * a.cols + i] is not None] for r, n in enumerate(rows_named)}
    atlas = {
        "frames": [{"filename": names[c], "frame": {"x": c * FW, "y": 0, "w": FW, "h": FH}, "rotated": False, "trimmed": False,
                    "spriteSourceSize": {"x": 0, "y": 0, "w": FW, "h": FH}, "sourceSize": {"w": FW, "h": FH}, "pivot": pivot}
                   for c in range(len(cells))],
        "meta": {"app": "fal-media game-sprites", "image": "strip.png", "format": "RGBA8888", "size": {"w": FW * len(cells), "h": FH},
                 "scale": "1", "fps": a.fps, "frame_size": [FW, FH], "pixel_art": pixel},
    }
    if animations:
        atlas["meta"]["animations"] = animations
    (out / "atlas.json").write_text(json.dumps(atlas, indent=2))
    gs = a.scale if pixel else max(1, round(256 / FH)) if FH < 256 else 1
    shots = []
    for cell in cells:
        bg = Image.new("RGBA", (FW, FH), (226, 232, 240, 255))
        bg.alpha_composite(Image.fromarray(cell, "RGBA"))
        shots.append(bg.convert("RGB").resize((FW * gs, FH * gs), Image.NEAREST if pixel else Image.LANCZOS))
    shots[0].save(out / "preview.gif", save_all=True, append_images=shots[1:], duration=int(1000 / a.fps), loop=0)
    report.update({"frame_size": [FW, FH], "frames": len(cells), "pixel_art": pixel})
    (out / "report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps({k: report[k] for k in report if k != "boxes"}))


def parts(a):
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    named = []
    for spec in a.layers:
        if "=" not in spec:
            raise SystemExit(f"parts: give each layer as NAME=FILE, got {spec!r}")
        name, file = spec.split("=", 1)
        named.append((name, load_rgba(file)))
    sizes = {im.shape[:2] for _, im in named}
    if len(sizes) != 1:
        raise SystemExit(f"parts: layers differ in size {sorted(sizes)}: use the layers of one layer-decomposition call")
    names = [n for n, _ in named]
    if a.body not in names:
        raise SystemExit(f"parts: --body {a.body!r} is not one of {names}")
    report = {"parts": names, "body": a.body}
    if a.pixel != "off":
        comp = np.zeros_like(named[0][1])
        for _, im in named:  # composite back to front, to find the one grid every part shares
            m = im[..., 3] > 0
            comp[m] = im[m]
        m = comp[..., 3] >= 128
        if a.pixel == "auto":
            p, _, r = period_and_phase(edges(comp[..., :3], m, 0), 3.0, 48.0)
            if p is None:
                raise SystemExit("parts: could not find a pixel grid: pass --pixel N, or --pixel off for painted art")
            report["pixel"] = {"mode": "auto", "period": round(p, 2), "grid_strength": round(r, 3)}
        else:
            p = float(a.pixel)
            report["pixel"] = {"mode": "fixed", "period": p}
        _, ox, _ = period_and_phase(edges(comp[..., :3], m, 0), p, p, 1)
        _, oy, _ = period_and_phase(edges(comp[..., :3], m, 1), p, p, 1)
        h, w = comp.shape[:2]
        nx, ny = int(math.ceil((w - ox % p) / p)) + 1, int(math.ceil((h - oy % p) / p)) + 1

        def to_grid(im):  # same grid and canvas for every part, so they stay registered
            o = np.zeros((ny, nx, 4), np.uint8)
            for j in range(ny):
                y0, y1 = int(round(oy % p - p + j * p + p * 0.2)), int(round(oy % p + j * p - p * 0.2))
                y0, y1 = max(y0, 0), min(y1, h)
                if y1 <= y0:
                    continue
                for i in range(nx):
                    x0, x1 = int(round(ox % p - p + i * p + p * 0.2)), int(round(ox % p + i * p - p * 0.2))
                    x0, x1 = max(x0, 0), min(x1, w)
                    if x1 <= x0:
                        continue
                    blk = im[y0:y1, x0:x1].reshape(-1, 4)
                    op = blk[blk[:, 3] >= 128]
                    if len(op) * 2 < len(blk):
                        continue
                    q = op[:, :3] // 4
                    cols, cnt = np.unique(q, axis=0, return_counts=True)
                    o[j, i, :3] = np.median(op[(q == cols[cnt.argmax()]).all(1)][:, :3], 0)
                    o[j, i, 3] = 255
            return o

        named = [(n, to_grid(im)) for n, im in named]
        if a.colours:
            src = load_rgba(a.ref) if a.ref else np.concatenate([im[im[..., 3] == 255] for _, im in named])[None]
            pal = make_palette(src[src[..., 3] >= 128][:, :3], a.colours)
            named = [(n, apply_palette(im, pal)) for n, im in named]
            report["palette"] = len(pal)
    else:
        for _, im in named:
            im[(im[..., 3] > 0) & (im[..., 3] < 128)] = 0  # drop the faint fringe, keep soft edges
    H, W = named[0][1].shape[:2]
    body = dict(named)[a.body][..., 3] > 0
    if not body.any():
        raise SystemExit(f"parts: the {a.body!r} layer is empty")
    near_body = body.copy()
    r = max(1, round(min(H, W) / 64))  # "touching": within about 1.5% of the canvas
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            near_body |= np.roll(np.roll(body, dy, 0), dx, 1)
    by, bx = np.nonzero(body)
    bc = np.array([bx.mean(), by.mean()])
    rig = {"size": [W, H], "order": names, "pixel_art": a.pixel != "off", "parts": []}
    for name, im in named:
        mk = im[..., 3] > 0
        if not mk.any():
            rig["parts"].append({"name": name, "file": f"{name}.png", "empty": True})
            continue
        ys, xs = np.nonzero(mk)
        entry = {"name": name, "file": f"{name}.png", "bbox": [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]}
        if name == a.body:
            entry["joint"] = [round(float(bx.mean()), 1), float(by.max())]  # hips: the root
            entry["parent"] = None
        else:
            ty, tx = np.nonzero(mk & near_body)
            if len(tx):
                d = np.hypot(tx - bc[0], ty - bc[1])
                close = d <= np.percentile(d, 15)
                entry["joint"] = [round(float(tx[close].mean()), 1), round(float(ty[close].mean()), 1)]
                entry["parent"] = a.body
            else:
                entry["joint"] = [round(float(xs.mean()), 1), round(float(ys.mean()), 1)]
                entry["parent"] = None
                entry["detached"] = True
        Image.fromarray(im, "RGBA").save(out / f"{name}.png")
        rig["parts"].append(entry)
    (out / "rig.json").write_text(json.dumps(rig, indent=2))
    # apart.png: parts pushed away from the body centre (joints marked), to check the cut
    S = max(1, round(320 / H))
    pad = W // 3
    sheet = Image.new("RGBA", (W + 2 * pad, H + 2 * pad), (232, 236, 240, 255))
    dots = []
    for e, (name, im) in zip(rig["parts"], named):
        if e.get("empty"):
            continue
        cx, cy = (e["bbox"][0] + e["bbox"][2]) / 2, (e["bbox"][1] + e["bbox"][3]) / 2
        v = np.array([cx, cy]) - bc
        n = np.linalg.norm(v)
        off = (v / n * (W * 0.16)).round().astype(int) if n > 1e-6 and name != a.body else np.array([0, 0])
        sheet.alpha_composite(Image.fromarray(im, "RGBA"), (int(pad + off[0]), int(pad + off[1])))
        if name != a.body:
            dots.append(((pad + off[0] + e["joint"][0]) * S, (pad + off[1] + e["joint"][1]) * S))
    sheet = sheet.resize((sheet.width * S, sheet.height * S), Image.NEAREST if a.pixel != "off" else Image.LANCZOS)
    d = ImageDraw.Draw(sheet)
    for x, y in dots:
        d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=(47, 91, 211, 255), outline=(255, 255, 255, 255))
    sheet.save(out / "apart.png")
    report.update({"canvas": [W, H], "joints": {e["name"]: e.get("joint") for e in rig["parts"]}, "detached": [e["name"] for e in rig["parts"] if e.get("detached")]})
    print(json.dumps(report))


def sample_grid(rgba, x0, y0, period_x, period_y, nx, ny):
    """Exactly nx x ny art pixels from the box at (x0, y0): the most common colour in each block's middle."""
    h, w = rgba.shape[:2]
    out = np.zeros((ny, nx, 4), np.uint8)
    for j in range(ny):
        ya, yb = int(round(y0 + (j + 0.2) * period_y)), int(round(y0 + (j + 0.8) * period_y))
        ya, yb = max(ya, 0), min(max(yb, ya + 1), h)
        for i in range(nx):
            xa, xb = int(round(x0 + (i + 0.2) * period_x)), int(round(x0 + (i + 0.8) * period_x))
            xa, xb = max(xa, 0), min(max(xb, xa + 1), w)
            if ya >= h or xa >= w:
                continue
            blk = rgba[ya:yb, xa:xb].reshape(-1, 4)
            op = blk[blk[:, 3] >= 128]
            if len(op) * 2 < len(blk):
                continue
            q = op[:, :3] // 4
            cols, cnt = np.unique(q, axis=0, return_counts=True)
            out[j, i, :3] = np.median(op[(q == cols[cnt.argmax()]).all(1)][:, :3], 0)
            out[j, i, 3] = 255
    return out


def seam_score(t):
    """How much a tile's right edge differs from its left (x) and its bottom from its top (y), relative to
    neighbouring columns/rows inside it: about 1 or less = repeats next to a copy of itself without a seam."""
    if (t[..., 3] < 255).any():
        return None  # tiles with transparent parts aren't meant to repeat on their own
    a = t[..., :3].astype(int)
    inner_x = np.abs(a[:, 1:] - a[:, :-1]).sum(-1).mean() + 1
    inner_y = np.abs(a[1:] - a[:-1]).sum(-1).mean() + 1
    return {"x": round(float(np.abs(a[:, 0] - a[:, -1]).sum(-1).mean() / inner_x), 2), "y": round(float(np.abs(a[0] - a[-1]).sum(-1).mean() / inner_y), 2)}


def rim(t):
    """Brightness of a solid tile's outer rim (1/8 of its size, 2 px on a 16 px tile) minus its inside, 0-255.
    A tile cut from a chunk the model lit as one object (a lighter middle) has a darker rim; laid next to
    copies of itself that shows as a checkerboard even when the edges match. Flat fills score about 0."""
    if (t[..., 3] < 255).any():
        return None
    lum = t[..., :3].astype(float) @ np.array([0.299, 0.587, 0.114])
    h, w = lum.shape
    ry, rx = max(1, round(h / 8)), max(1, round(w / 8))
    inside = np.zeros_like(lum, bool)
    inside[ry : h - ry, rx : w - rx] = True
    return round(float(lum[~inside].mean() - lum[inside].mean()), 1)


def tiles(a):
    out = Path(a.out)
    (out / "tiles").mkdir(parents=True, exist_ok=True)
    for old in (out / "tiles").glob("*.png"):
        old.unlink()
    im = load_rgba(a.sheet, key_background=not a.grid)
    H, W = im.shape[:2]
    report = {"sheet": a.sheet, "size": [W, H]}
    period = a.period
    if a.tile == "auto" and period is None:
        m = im[..., 3] >= 128
        period, _, r = period_and_phase(edges(im[..., :3], m, 0), 3.0, 64.0)
        if period is None:
            raise SystemExit("tiles: could not find a pixel grid: pass --tile N")
        report["pixel"] = {"period": round(period, 2), "grid_strength": round(r, 3)}
    made = []  # (name, art rgba, source box)

    def n_for(px):  # art pixels across a tile that is px screen pixels wide
        return int(a.tile) if a.tile != "auto" else max(4, int(round(px / period)))

    if a.grid:
        cols, rows = (int(v) for v in a.grid.lower().split("x"))
        cw, ch = W / cols, H / rows
        n = n_for(cw)
        for r_ in range(rows):
            for c in range(cols):
                x0, y0 = c * cw, r_ * ch
                cell = im[int(y0) : int(y0 + ch), int(x0) : int(x0 + cw)]
                if (cell[..., 3] > 0).mean() < 0.02:
                    continue
                made.append((f"r{r_}c{c}", sample_grid(im, x0, y0, cw / n, ch / n, n, n), [int(x0), int(y0), int(cw), int(ch)]))
        report["mode"] = {"grid": [cols, rows], "tile_art_px": n}
    else:
        # objects: separate pieces in reading order (rows of pieces, then left to right)
        mask = im[..., 3] > 0
        k = 4
        small = np.zeros(((H + k - 1) // k, (W + k - 1) // k), bool)
        for dy in range(k):
            for dx in range(k):
                part = mask[dy::k, dx::k]
                small[: part.shape[0], : part.shape[1]] |= part
        lab, nb = label(small)
        sizes = np.bincount(lab.ravel())
        objs = []
        for i in range(1, nb + 1):
            if sizes[i] < 0.002 * small.size:
                continue  # specks
            ys, xs = np.nonzero(lab == i)
            objs.append([int(xs.min() * k), int(ys.min() * k), int(min((xs.max() + 1) * k, W)), int(min((ys.max() + 1) * k, H))])
        if not objs:
            raise SystemExit("tiles: no pieces found")
        # reading order: rows by where pieces stand (their bottom edge), then left to right
        tol = 0.5 * float(np.median([b[3] - b[1] for b in objs]))
        objs.sort(key=lambda b: b[3])
        rows_, cur = [], []
        for b in objs:
            if cur and b[3] - cur[0][3] > tol:
                rows_.append(cur)
                cur = []
            cur.append(b)
        rows_.append(cur)
        objs = [b for row in rows_ for b in sorted(row, key=lambda b: b[0])]
        # tighten each box to its opaque pixels at full resolution
        boxes = []
        for b in objs:
            sub = im[b[1] : b[3], b[0] : b[2], 3] > 0
            ys, xs = np.nonzero(sub)
            boxes.append([b[0] + int(xs.min()), b[1] + int(ys.min()), b[0] + int(xs.max()) + 1, b[1] + int(ys.max()) + 1])
        report["objects"] = [{"k": i, "box": [b[0], b[1], b[2] - b[0], b[3] - b[1]]} for i, b in enumerate(boxes)]
        splits = {}
        for spec in a.split or []:
            kk, cr = spec.split("=")
            splits[int(kk)] = tuple(int(v) for v in cr.lower().split("x"))
        bad = [kk for kk in splits if kk >= len(boxes)]
        if bad:
            raise SystemExit(f"tiles: --split object {bad} doesn't exist; report.json lists {len(boxes)} objects")
        if a.iso:
            if a.tile == "auto":
                raise SystemExit("tiles: --iso needs --tile N (the floor diamond's width in art pixels, e.g. 32)")
            n = int(a.tile)
            for i, (x0, y0, x1, y1) in enumerate(boxes):
                w, h = x1 - x0, y1 - y0
                p = w / n
                flat = 1.75 <= w / h <= 2.25
                ny = n // 2 if flat else max(1, int(round(h / p)))
                t = sample_grid(im, x0, y0, p, h / ny, n, ny)
                if flat:  # exact 2:1 diamond: clear outside, fill holes inside from the nearest row
                    yy, xx = np.mgrid[0:ny, 0:n]
                    inside = np.abs((xx + 0.5) - n / 2) / (n / 2) + np.abs((yy + 0.5) - ny / 2) / (ny / 2) <= 1.0
                    t[~inside] = 0
                    for y_, x_ in zip(*np.nonzero(inside & (t[..., 3] == 0))):
                        row = np.nonzero(t[y_, :, 3])[0]
                        if len(row):
                            t[y_, x_] = t[y_, row[np.abs(row - x_).argmin()]]
                made.append((f"o{i}", t, [x0, y0, w, h]))
            report["mode"] = {"iso": True, "tile_art_px": n, "flat": [f"o{i}" for i, b in enumerate(boxes) if 1.75 <= (b[2] - b[0]) / (b[3] - b[1]) <= 2.25]}
        else:
            # split pieces become N x N tiles; whole pieces (props, odd shapes) keep their own shape at
            # the split tiles' pixel size, so a small floating block isn't stretched to a full tile
            if period is None and splits:  # no --period: the split tiles set the art-pixel size
                n0 = int(a.tile)
                period = float(np.median([(boxes[kk][2] - boxes[kk][0]) / cs / n0 for kk, (cs, rs) in splits.items()]))
            for i, (x0, y0, x1, y1) in enumerate(boxes):
                if i in splits:
                    cs, rs = splits[i]
                    tw, th = (x1 - x0) / cs, (y1 - y0) / rs
                    n = n_for(tw)
                    for r_ in range(rs):
                        for c in range(cs):
                            made.append((f"o{i}_r{r_}c{c}", sample_grid(im, x0 + c * tw, y0 + r_ * th, tw / n, th / n, n, n), [int(x0 + c * tw), int(y0 + r_ * th), int(tw), int(th)]))
                else:
                    w, h = x1 - x0, y1 - y0
                    if period:
                        nx, ny = max(1, int(round(w / period))), max(1, int(round(h / period)))
                    else:
                        raise SystemExit("tiles: pieces that aren't split need the art-pixel size: pass --period P (screen px per art pixel), or --tile auto")
                    made.append((f"o{i}", sample_grid(im, x0, y0, w / nx, h / ny, nx, ny), [x0, y0, w, h]))
            report["mode"] = {"objects": True, "splits": {str(kk): list(v) for kk, v in splits.items()}, "art_px_period": round(period, 2) if period else None}
    if a.colours:
        src = load_rgba(a.ref) if a.ref else np.concatenate([t[t[..., 3] == 255] for _, t, _ in made])[None]
        pal = make_palette(src[src[..., 3] >= 128][:, :3], a.colours)
        made = [(nm, apply_palette(t, pal), b) for nm, t, b in made]
        report["palette"] = len(pal)
    per_row = 8
    cw = max(t.shape[1] for _, t, _ in made)
    rh = max(t.shape[0] for _, t, _ in made)
    rows_n = (len(made) + per_row - 1) // per_row
    sheet = np.zeros((rows_n * rh, per_row * cw, 4), np.uint8)
    entries, seams, lit = [], {}, {}
    for i, (nm, t, b) in enumerate(made):
        x, y = (i % per_row) * cw, (i // per_row) * rh + (rh - t.shape[0])
        sheet[y : y + t.shape[0], x : x + t.shape[1]] = t
        Image.fromarray(t, "RGBA").save(out / "tiles" / f"{i:02d}_{nm}.png")
        sc = seam_score(t)
        if sc is not None:
            seams[nm] = sc
            lit[nm] = rim(t)
        entries.append({"i": i, "name": nm, "file": f"tiles/{i:02d}_{nm}.png", "x": x, "y": y, "w": int(t.shape[1]), "h": int(t.shape[0]), "source": b, "seam": sc})
    Image.fromarray(sheet, "RGBA").save(out / "tileset.png")
    S = max(1, round(512 / max(sheet.shape[1], 1)))
    Image.fromarray(sheet, "RGBA").resize((sheet.shape[1] * S, sheet.shape[0] * S), Image.NEAREST).save(out / f"tileset_x{S}.png")
    (out / "tiles.json").write_text(json.dumps({"image": "tileset.png", "cell": [cw, rh], "per_row": per_row, "tiles": entries}, indent=2))
    # repeats.png: every solid tile laid 3 x 3 next to copies of itself. The seam score only compares
    # edges; this shows patterns too (a lighter centre turns into a visible checkerboard).
    solid = [t for _, t, _ in made if not (t[..., 3] < 255).any()]
    if solid:
        th, tw = solid[0].shape[:2]
        per = min(6, len(solid))
        gap = max(2, tw // 4)
        rep_ = np.full(((len(solid) + per - 1) // per * (3 * th + gap) + gap, per * (3 * tw + gap) + gap, 4), (226, 232, 240, 255), np.uint8)
        for i, t in enumerate(solid):
            if t.shape[:2] != (th, tw):
                continue
            y, x = gap + (i // per) * (3 * th + gap), gap + (i % per) * (3 * tw + gap)
            rep_[y : y + 3 * th, x : x + 3 * tw] = np.tile(t, (3, 3, 1))
        RS = max(1, round(768 / rep_.shape[1]))
        Image.fromarray(rep_, "RGBA").resize((rep_.shape[1] * RS, rep_.shape[0] * RS), Image.NEAREST).save(out / "repeats.png")
    report.update({"tiles": len(made), "seams": seams, "rim": lit,
                   "repeats": {k: ("both" if v["x"] <= 1.5 and v["y"] <= 1.5 else "x" if v["x"] <= 1.5 else "y" if v["y"] <= 1.5 else "no") for k, v in seams.items()}})
    # fills (tiles that repeat both ways) whose rim differs from their inside show a grid when laid in an area
    report["grid_when_repeated"] = [k for k, r in report["repeats"].items() if r == "both" and abs(lit[k]) > RIM_LIMIT]
    (out / "report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps({k: report[k] for k in report if k not in ("objects",)} | {"objects": len(report.get("objects", []))}))


def lift_foot(im, side, dy):
    """Raise one foot (the lowest part of the sprite on one side) by dy px: a front or back step."""
    h, w = im.shape[:2]
    op = im[..., 3] > 0
    ys, xs = np.nonzero(op)
    bottom = ys.max()
    feet_h = max(2, round(0.14 * (bottom - ys.min() + 1)))
    low = op.copy()
    low[: bottom - feet_h + 1] = False
    fx = np.unique(np.nonzero(low)[1])
    gaps = np.diff(fx)
    cut = fx[gaps.argmax()] + 0.5 if len(gaps) and gaps.max() > 1 else float(xs.mean())
    cols = np.arange(w) <= cut if side == "L" else np.arange(w) > cut
    region = np.zeros((h, w), bool)
    region[bottom - feet_h :, :] = True
    region &= cols[None, :] & op
    out = im.copy()
    out[region] = 0
    ry, rx = np.nonzero(region)
    keep = ry - dy >= 0
    out[ry[keep] - dy, rx[keep]] = im[ry[keep], rx[keep]]
    return out


def stepguide(a):
    atlas = json.loads((Path(a.clean) / "atlas.json").read_text())
    strip = np.array(Image.open(Path(a.clean) / "strip.png").convert("RGBA"))
    anims = atlas["meta"].get("animations")
    if not anims:
        raise SystemExit("stepguide: the atlas has no animations: clean the sheet with --anims first")
    names = list(anims)
    want = [n.strip() for n in a.rows.split(",") if n.strip()]
    bad = [n for n in want if n not in anims]
    if bad:
        raise SystemExit(f"stepguide: {bad} not in the atlas animations {names}")
    cols = max(len(v) for v in anims.values())
    sheet = Image.open(a.sheet).convert("RGBA")
    W, H = sheet.size
    cw, ch = W / cols, H / len(names)
    frames = {f["filename"]: f["frame"] for f in atlas["frames"]}
    guide = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for r, n in enumerate(names):
        if n not in want:  # keep this row exactly as generated
            box = (0, round(r * ch), W, round((r + 1) * ch))
            guide.paste(sheet.crop(box), box[:2])
            continue
        f = frames[anims[n][0]]
        base = strip[f["y"] : f["y"] + f["h"], f["x"] : f["x"] + f["w"]]
        op = np.nonzero(base[..., 3] > 0)[0]
        dy = a.lift or max(1, round((op.max() - op.min() + 1) / 11))
        up = np.zeros_like(base)
        up[:-1] = base[1:]
        poses = [lift_foot(base, "L", dy), up, lift_foot(base, "R", dy), up]
        # scale to the size the row's frames had on the sheet (median sprite height in its cells)
        hs = []
        for c in range(cols):
            cell = np.array(sheet.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch))))[..., 3] > 16
            yy = np.nonzero(cell.any(1))[0]
            if len(yy):
                hs.append(yy.max() - yy.min() + 1)
        k = max(1, round(float(np.median(hs)) / (op.max() - op.min() + 1))) if hs else 8
        for c, pose in enumerate(poses[:cols]):
            big = Image.fromarray(pose, "RGBA").resize((pose.shape[1] * k, pose.shape[0] * k), Image.NEAREST)
            x = round(c * cw + (cw - big.width) / 2)
            y = round((r + 1) * ch - 0.06 * ch - big.height)
            guide.alpha_composite(big, (x, max(0, y)))
    guide.save(a.out)
    print(json.dumps({"guide": a.out, "size": [W, H], "rows": want, "kept": [n for n in names if n not in want]}))


def main():
    ap = argparse.ArgumentParser(description="Sprite sheets for games: grid picture, sheet cleaner, layer parts, tilesets, step guides.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    g = sub.add_parser("grid", help="make an alignment grid picture")
    g.add_argument("out")
    g.add_argument("--cols", type=int, required=True)
    g.add_argument("--rows", type=int, required=True)
    g.add_argument("--cell", default="512x512", help="cell size WxH in px")
    c = sub.add_parser("clean", help="turn a generated sheet into game-ready frames")
    c.add_argument("sheet")
    c.add_argument("--cols", type=int, required=True)
    c.add_argument("--rows", type=int, required=True)
    c.add_argument("--out", required=True)
    c.add_argument("--pixel", default="auto")
    c.add_argument("--ref")
    c.add_argument("--ref-height", type=int)
    c.add_argument("--colours", type=int, default=24)
    c.add_argument("--max-height", type=int)
    c.add_argument("--anims")
    c.add_argument("--fps", type=float, default=10)
    c.add_argument("--scale", type=int, default=4)
    pa = sub.add_parser("parts", help="character parts from layer-decomposition: registered parts + joints")
    pa.add_argument("layers", nargs="+", help="NAME=FILE, back to front, without the background layer")
    pa.add_argument("--body", required=True, help="the part the others attach to")
    pa.add_argument("--out", required=True)
    pa.add_argument("--pixel", default="auto")
    pa.add_argument("--ref")
    pa.add_argument("--colours", type=int, default=24)
    tl = sub.add_parser("tiles", help="a tileset sheet into exact pixel-art tiles")
    tl.add_argument("sheet")
    tl.add_argument("--out", required=True)
    tl.add_argument("--tile", default="auto", help="art pixels per tile side (e.g. 16), or auto")
    tl.add_argument("--grid", help="CxR: cut along the sheet's grid cells")
    tl.add_argument("--split", action="append", help="K=CxR: cut object K into C x R tiles (repeatable)")
    tl.add_argument("--period", type=float, help="screen px per art pixel; whole pieces keep their own size at it (props)")
    tl.add_argument("--iso", action="store_true", help="isometric items: N px wide, flat tiles snapped to an N x N/2 diamond")
    tl.add_argument("--ref", help="take the palette from this picture (not a character: it lacks the tiles' colours)")
    tl.add_argument("--colours", type=int, default=64)
    sg = sub.add_parser("stepguide", help="a pose guide for front/back walk rows that barely move")
    sg.add_argument("clean", help="output folder of clean --anims")
    sg.add_argument("--sheet", required=True, help="the sheet that folder was cleaned from")
    sg.add_argument("--rows", required=True, help="animations to rebuild, e.g. down,up")
    sg.add_argument("--out", required=True)
    sg.add_argument("--lift", type=int, help="px to raise a foot (default: sprite height / 11)")
    a = ap.parse_args()
    if a.cmd == "stepguide":
        return stepguide(a)
    if a.cmd == "tiles":
        return tiles(a)
    if a.cmd == "grid":
        return grid(a)
    if a.cmd == "parts":
        return parts(a)
    if a.ref_height and not a.ref:
        c.error("--ref-height needs --ref")
    clean(a)


if __name__ == "__main__":
    main()
