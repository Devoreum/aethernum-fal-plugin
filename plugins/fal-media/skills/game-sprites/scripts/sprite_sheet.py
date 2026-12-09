#!/usr/bin/env python3
"""Sprite sheets for games, made with Nano Banana 3: a grid picture to guide the model,
and a cleaner that turns the sheet it returns into game-ready frames.

  sprite_sheet.py grid  --cols C --rows R --cell WxH OUT.png
  sprite_sheet.py clean SHEET.png --cols C --rows R --out DIR [options]
  sprite_sheet.py parts NAME=LAYER.png ... --body NAME --out DIR [--pixel auto|N|off] [--ref CHAR.png]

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

Needs Python 3 with Pillow and NumPy (pip install pillow numpy).
"""
import argparse, json, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ALPHA_MIN = 16  # Nano Banana 3 leaves alpha 1-15 specks in "empty" areas: treat as empty


def load_rgba(path):
    im = np.array(Image.open(path).convert("RGBA"))
    if (im[..., 3] < 250).mean() < 0.01:  # no real transparency: key out the flat background,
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
    atlas = {
        "frames": [{"filename": f"{c:02d}", "frame": {"x": c * FW, "y": 0, "w": FW, "h": FH}, "rotated": False, "trimmed": False,
                    "spriteSourceSize": {"x": 0, "y": 0, "w": FW, "h": FH}, "sourceSize": {"w": FW, "h": FH}, "pivot": pivot}
                   for c in range(len(cells))],
        "meta": {"app": "fal-media game-sprites", "image": "strip.png", "format": "RGBA8888", "size": {"w": FW * len(cells), "h": FH},
                 "scale": "1", "fps": a.fps, "frame_size": [FW, FH], "pixel_art": pixel},
    }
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


def main():
    ap = argparse.ArgumentParser(description="Sprite sheets for games: grid picture, sheet cleaner, layer parts.")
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
    c.add_argument("--fps", type=float, default=10)
    c.add_argument("--scale", type=int, default=4)
    pa = sub.add_parser("parts", help="character parts from layer-decomposition: registered parts + joints")
    pa.add_argument("layers", nargs="+", help="NAME=FILE, back to front, without the background layer")
    pa.add_argument("--body", required=True, help="the part the others attach to")
    pa.add_argument("--out", required=True)
    pa.add_argument("--pixel", default="auto")
    pa.add_argument("--ref")
    pa.add_argument("--colours", type=int, default=24)
    a = ap.parse_args()
    if a.cmd == "grid":
        return grid(a)
    if a.cmd == "parts":
        return parts(a)
    if a.ref_height and not a.ref:
        c.error("--ref-height needs --ref")
    clean(a)


if __name__ == "__main__":
    main()
