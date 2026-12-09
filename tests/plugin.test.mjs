// The plugin's own tests. No fal key, no network, nothing spent:
//   - every skill's example input passes its endpoint's schema (fal's, as generated)
//   - bad inputs are refused before anything is sent
//   - the whole fal protocol (submit / status / result / cancel / upload / multipart / downloads)
//     against a local fake fal that checks every request the way fal's official client sends it
//   - the generated files match the catalog (every endpoint has a schema + a SKILL.md section with fal's price)
//   - game-sprites' sheet cleaner, parts, tiles and stepguide on synthetic art (when Python with Pillow + NumPy is there)
//
// Run: node --test tests/
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawnSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { SKILLS } from "../tools/catalog.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN = path.join(ROOT, "plugins", "fal-media");
const SCRIPT = path.join(PLUGIN, "scripts", "fal.mjs");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "fal-plugin-test-"));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const runSync = (args, env = {}) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env: { PATH: process.env.PATH, HOME: TMP, ...env } });
function runAsync(args, env = {}) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [SCRIPT, ...args], { env: { PATH: process.env.PATH, HOME: TMP, ...env } });
    let stdout = "";
    let stderr = "";
    p.stdout.on("data", (c) => (stdout += c));
    p.stderr.on("data", (c) => (stderr += c));
    p.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

test("every endpoint in the catalog has its schema file and a section in its SKILL.md", () => {
  for (const skill of SKILLS) {
    const md = fs.readFileSync(path.join(PLUGIN, "skills", skill.name, "SKILL.md"), "utf8");
    assert.match(md, new RegExp(`^---\\nname: ${skill.name}\\n`), `${skill.name}: frontmatter name`);
    for (const ep of skill.endpoints) {
      const f = path.join(PLUGIN, "skills", skill.name, "schemas", ep.id.replaceAll("/", "__") + ".json");
      const s = JSON.parse(fs.readFileSync(f, "utf8"));
      assert.equal(s.endpoint_id, ep.id);
      assert.ok(s.input?.properties && s.output?.properties, `${ep.id}: input and output schemas`);
      assert.ok(md.includes(`## \`${ep.id}\``), `${ep.id}: section in ${skill.name}/SKILL.md`);
      const section = md.slice(md.indexOf(`## \`${ep.id}\``)).split(/\n## `/)[0];
      assert.match(section, /\n\*\*Price\*\* \(fal's model page\): \S/, `${ep.id}: fal's price in its section`);
      // Every input field of fal's schema is listed in the skill.
      for (const field of Object.keys(s.input.properties)) assert.ok(md.includes(`| \`${field}\``), `${ep.id}: field ${field} listed`);
    }
  }
});

// game-sprites: the sheet cleaner on a synthetic pixel-art sheet (needs Python 3 + Pillow + NumPy;
// set PYTHON to pick the interpreter, skipped when they're missing).
const PY = process.env.PYTHON || "python3";
const SPRITE = path.join(PLUGIN, "skills", "game-sprites", "scripts", "sprite_sheet.py");
const hasPillow = spawnSync(PY, ["-c", "import PIL, numpy"], { encoding: "utf8" }).status === 0;

test("game-sprites: grid picture has the asked size and ratio", { skip: !hasPillow && "no Python with Pillow + NumPy" }, () => {
  const out = path.join(TMP, "grid.png");
  const r = spawnSync(PY, ["-I", SPRITE, "grid", out, "--cols", "4", "--rows", "2", "--cell", "480x540"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), { grid: out, size: [1920, 1080], ratio: "16:9" });
});

test("game-sprites: clean recovers the pixel grid, frames, palette and atlas (transparent and white sheets)", { skip: !hasPillow && "no Python with Pillow + NumPy" }, () => {
  // 3x2 cells; each sprite is 8x16 opaque art pixels (on a 12x16 canvas) drawn at 10 px per art pixel, legs moving per frame,
  // one sprite straddling its cell's right edge; a 2 px speck; a white-background copy.
  const make = `
import sys, numpy as np
from PIL import Image
P = 10
sheet = np.zeros((600, 900, 4), np.uint8)
for c in range(6):
    art = np.zeros((16, 12, 4), np.uint8)
    art[0:8, 2:10] = (230, 120, 40, 255)           # head + body (orange)
    art[3, 7] = (20, 20, 20, 255)                  # eye
    art[5:8, 4:6] = (255, 255, 255, 255)          # white chest: must survive keying a white background
    art[8:13, 3:9] = (200, 40, 40, 255)            # coat (red)
    leg = c % 3
    art[13:16, 3 + leg:5 + leg] = (60, 140, 60, 255)   # boots (green), moving
    art[13:16, 7 - leg:9 - leg] = (60, 140, 60, 255)
    big = np.kron(art, np.ones((P, P, 1), np.uint8))
    x = (c % 3) * 300 + 90 + (60 if c == 2 else 0)
    y = (c // 3) * 300 + 60
    sheet[y:y + big.shape[0], x:x + big.shape[1]] = big
sheet[20:22, 20:22] = (230, 120, 40, 255)          # speck
Image.fromarray(sheet, "RGBA").save(sys.argv[1])
white = Image.new("RGBA", (900, 600), (255, 255, 255, 255)); white.alpha_composite(Image.fromarray(sheet, "RGBA"))
white.convert("RGB").save(sys.argv[2])
`;
  const sheet = path.join(TMP, "sheet.png");
  const white = path.join(TMP, "sheet_white.png");
  const mk = spawnSync(PY, ["-I", "-c", make, sheet, white], { encoding: "utf8" });
  assert.equal(mk.status, 0, mk.stderr);
  for (const [name, file] of [["transparent", sheet], ["white", white]]) {
    const out = path.join(TMP, `clean-${name}`);
    const r = spawnSync(PY, ["-I", SPRITE, "clean", file, "--cols", "3", "--rows", "2", "--out", out, "--colours", "8"], { encoding: "utf8" });
    assert.equal(r.status, 0, `${name}: ${r.stderr}`);
    const rep = JSON.parse(fs.readFileSync(path.join(out, "report.json"), "utf8"));
    assert.deepEqual(rep.empty_cells, [], `${name}: no empty cells`);
    assert.ok(Math.abs(rep.pixel.period - 10) < 0.3, `${name}: pixel period ${rep.pixel.period} ≈ 10`);
    assert.equal(rep.frames, 6);
    const atlas = JSON.parse(fs.readFileSync(path.join(out, "atlas.json"), "utf8"));
    assert.equal(atlas.frames.length, 6);
    const [fw, fh] = atlas.meta.frame_size;
    // the art is 8 x 16 opaque art pixels (columns 2-9); frames add 1 px of padding on each side, ground line at the bottom
    assert.ok(fw >= 10 && fw <= 11 && fh >= 17 && fh <= 18, `${name}: native frame ${fw}x${fh} for 8x16 art`);
    for (const f of fs.readdirSync(path.join(out, "frames"))) assert.match(f, /^\d\d\.png$/);
    // white inside the sprite is kept, also when the sheet's background was white
    const wh = spawnSync(PY, ["-I", "-c", "import sys, numpy as np; from PIL import Image; a = np.array(Image.open(sys.argv[1]).convert('RGBA')); o = a[a[..., 3] == 255][:, :3].astype(int); print(int((o.min(1) > 225).sum()))", path.join(out, "strip.png")], { encoding: "utf8" });
    assert.ok(Number(wh.stdout) >= 6, `${name}: white chest kept (${wh.stdout.trim()} px)`);
    // the green boots survive the 8-colour palette
    const pal = spawnSync(PY, ["-I", "-c", "import sys, numpy as np; from PIL import Image; a = np.array(Image.open(sys.argv[1]).convert('RGBA')); o = a[a[..., 3] == 255][:, :3].astype(int); print(int(((o[:, 1] > o[:, 0] + 40) & (o[:, 1] > o[:, 2] + 40)).sum()))", path.join(out, "strip.png")], { encoding: "utf8" });
    assert.ok(Number(pal.stdout) > 0, `${name}: green pixels kept`);
  }
});

test("game-sprites: parts keeps layers registered, finds joints where parts touch the body, flags detached parts", { skip: !hasPillow && "no Python with Pillow + NumPy" }, () => {
  // 320x320 canvas at 10 px per art pixel: body block, a leg hanging under it, a tail touching its left side,
  // and a "hat" floating apart (detached).
  const make = `
import sys, numpy as np
from PIL import Image
P = 10
def layer(cells, colour):
    a = np.zeros((32, 32, 4), np.uint8)
    for (x0, y0, x1, y1) in cells: a[y0:y1, x0:x1] = colour
    return Image.fromarray(np.kron(a, np.ones((P, P, 1), np.uint8)), "RGBA")
d = sys.argv[1]
layer([(12, 8, 20, 20)], (230, 120, 40, 255)).save(d + "/body.png")
layer([(14, 19, 17, 28)], (60, 140, 60, 255)).save(d + "/leg.png")        # overlaps the body's bottom row
layer([(6, 14, 13, 16)], (200, 90, 30, 255)).save(d + "/tail.png")         # touches the body's left side
layer([(14, 1, 18, 4)], (40, 40, 200, 255)).save(d + "/hat.png")           # 4 art px above the body
`;
  const dir = path.join(TMP, "parts-in");
  fs.mkdirSync(dir, { recursive: true });
  const mk = spawnSync(PY, ["-I", "-c", make, dir], { encoding: "utf8" });
  assert.equal(mk.status, 0, mk.stderr);
  const out = path.join(TMP, "parts-out");
  const r = spawnSync(PY, ["-I", SPRITE, "parts", `tail=${dir}/tail.png`, `leg=${dir}/leg.png`, `body=${dir}/body.png`, `hat=${dir}/hat.png`, "--body", "body", "--out", out, "--colours", "8"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const rep = JSON.parse(r.stdout);
  assert.ok(Math.abs(rep.pixel.period - 10) < 0.3, `pixel period ${rep.pixel.period} ≈ 10`);
  assert.ok(rep.canvas.every((v) => v >= 32 && v <= 34), `native canvas 32-34 art px, got ${rep.canvas}`);
  const rig = JSON.parse(fs.readFileSync(path.join(out, "rig.json"), "utf8"));
  assert.deepEqual(rig.order, ["tail", "leg", "body", "hat"]);
  const P = Object.fromEntries(rig.parts.map((p) => [p.name, p]));
  // leg joint: at the top of the leg, where it meets the body (art y ≈ 19-20, x ≈ 14-17)
  assert.ok(P.leg.joint[1] >= 18 && P.leg.joint[1] <= 22 && P.leg.joint[0] >= 13 && P.leg.joint[0] <= 18, `leg joint ${P.leg.joint}`);
  // tail joint: at the tail's right end, by the body (x ≈ 12-13)
  assert.ok(P.tail.joint[0] >= 11 && P.tail.joint[0] <= 14, `tail joint ${P.tail.joint}`);
  assert.equal(P.leg.parent, "body");
  assert.equal(P.hat.detached, true);
  assert.deepEqual(rep.detached, ["hat"]);
  for (const n of ["tail", "leg", "body", "hat", "apart"]) assert.ok(fs.existsSync(path.join(out, `${n}.png`)), `${n}.png written`);
  // all parts share one canvas size
  const sizes = spawnSync(PY, ["-I", "-c", "import sys; from PIL import Image; print({Image.open(f).size for f in sys.argv[1:]})", ...["tail", "leg", "body", "hat"].map((n) => path.join(out, `${n}.png`))], { encoding: "utf8" });
  assert.equal(sizes.stdout.trim().split("),").length, 1, `one canvas size: ${sizes.stdout}`);
});

test("game-sprites: clean --anims names frames per row", { skip: !hasPillow && "no Python with Pillow + NumPy" }, () => {
  const sheet = path.join(TMP, "sheet.png"); // written by the clean test above
  if (!fs.existsSync(sheet)) return; // that test was skipped
  const out = path.join(TMP, "clean-anims");
  const r = spawnSync(PY, ["-I", SPRITE, "clean", sheet, "--cols", "3", "--rows", "2", "--out", out, "--colours", "8", "--anims", "walk,run"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const atlas = JSON.parse(fs.readFileSync(path.join(out, "atlas.json"), "utf8"));
  assert.deepEqual(atlas.frames.map((f) => f.filename), ["walk_0", "walk_1", "walk_2", "run_0", "run_1", "run_2"]);
  assert.deepEqual(atlas.meta.animations, { walk: ["walk_0", "walk_1", "walk_2"], run: ["run_0", "run_1", "run_2"] });
  const bad = spawnSync(PY, ["-I", SPRITE, "clean", sheet, "--cols", "3", "--rows", "2", "--out", out, "--anims", "only_one"], { encoding: "utf8" });
  assert.notEqual(bad.status, 0, "--anims must name one animation per row");
});

test("game-sprites: tiles cuts grid cells, splits joined pieces, snaps iso diamonds", { skip: !hasPillow && "no Python with Pillow + NumPy" }, () => {
  // 10 screen px per art pixel throughout.
  const make = `
import sys, numpy as np
from PIL import Image
P = 10
d = sys.argv[1]
rng = np.random.default_rng(1)
def big(a): return np.kron(a, np.ones((P, P, 1), np.uint8))
# grid sheet, 2x2 cells of 8x8 art px: a wrapping grass texture, grass-over-dirt, empty, a prop
g = np.zeros((16, 16, 4), np.uint8)
grass = np.zeros((8, 8, 4), np.uint8); grass[...] = (80, 150, 60, 255); grass[1::4, 1::4] = (110, 180, 80, 255)
edge = np.zeros((8, 8, 4), np.uint8); edge[:4] = (80, 150, 60, 255); edge[4:] = (150, 100, 50, 255)
g[0:8, 0:8] = grass; g[0:8, 8:16] = edge
g[11:16, 10:14] = (120, 120, 130, 255)   # a rock in the bottom-right cell
Image.fromarray(big(g), "RGBA").save(d + "/grid.png")
# split sheet: a 3x1 chunk of three 8x8 tiles (left end, middle, right end) and a small block apart
s = np.zeros((20, 40, 4), np.uint8)
s[2:10, 2:26] = (150, 100, 50, 255); s[2:4, 2:26] = (80, 150, 60, 255)
s[2:10, 2:3] = (60, 40, 20, 255); s[2:10, 25:26] = (60, 40, 20, 255)
s[14:18, 30:36] = (120, 120, 130, 255)
Image.fromarray(big(s), "RGBA").save(d + "/split.png")
# iso sheet: a flat diamond drawn 1.9:1 (38x20 art px) and a cube-ish block
iso = np.zeros((40, 100, 4), np.uint8)
for y in range(20):
    for x in range(38):
        if abs(x + 0.5 - 19) / 19 + abs(y + 0.5 - 10) / 10 <= 1: iso[5 + y, 5 + x] = (80, 150, 60, 255)
iso[4:36, 60:92] = (150, 100, 50, 255)
Image.fromarray(big(iso), "RGBA").save(d + "/iso.png")
# fills: a flat texture and the same texture with a darker 2 px rim (cut from a chunk lit as one object)
f = np.zeros((16, 32, 4), np.uint8)
for x0 in (0, 16):
    f[:, x0:x0 + 16] = (90, 60, 40, 255); f[1::4, x0 + 1:x0 + 16:4] = (110, 75, 50, 255)
f[0:2, 16:32] = f[14:16, 16:32] = f[:, 16:18] = f[:, 30:32] = (60, 40, 25, 255)
Image.fromarray(big(f), "RGBA").save(d + "/fills.png")
# props only: a tall tree (10x20 art px) and a small rock (6x4) on an empty sheet
pr = np.zeros((24, 30, 4), np.uint8)
pr[2:22, 2:12] = (60, 130, 60, 255); pr[18:22, 20:26] = (120, 120, 130, 255)
Image.fromarray(big(pr), "RGBA").save(d + "/props.png")
`;
  const dir = path.join(TMP, "tiles-in");
  fs.mkdirSync(dir, { recursive: true });
  const mk = spawnSync(PY, ["-I", "-c", make, dir], { encoding: "utf8" });
  assert.equal(mk.status, 0, mk.stderr);
  const run = (args) => { const r = spawnSync(PY, ["-I", SPRITE, "tiles", ...args], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  const tilesOf = (out) => JSON.parse(fs.readFileSync(path.join(out, "tiles.json"), "utf8")).tiles;

  // --grid: 3 non-empty cells of 8x8; the texture repeats both ways, grass-over-dirt only across
  const g = run([path.join(dir, "grid.png"), "--out", path.join(TMP, "tiles-grid"), "--grid", "2x2", "--tile", "8"]);
  assert.equal(g.tiles, 3, "empty cell skipped");
  assert.deepEqual(tilesOf(path.join(TMP, "tiles-grid")).map((t) => [t.name, t.w, t.h]), [["r0c0", 8, 8], ["r0c1", 8, 8], ["r1c1", 8, 8]]);
  assert.equal(g.repeats.r0c0, "both");
  assert.equal(g.repeats.r0c1, "x");
  assert.ok(fs.existsSync(path.join(TMP, "tiles-grid", "repeats.png")), "repeats.png written");

  // objects + --split: the chunk is object 0 (higher row), cut into 3 tiles of 8x8; the small block keeps its shape (6x4)
  const sp = run([path.join(dir, "split.png"), "--out", path.join(TMP, "tiles-split"), "--tile", "8", "--split", "0=3x1"]);
  assert.equal(sp.objects, 2);
  const st = tilesOf(path.join(TMP, "tiles-split"));
  assert.deepEqual(st.map((t) => [t.name, t.w, t.h]), [["o0_r0c0", 8, 8], ["o0_r0c1", 8, 8], ["o0_r0c2", 8, 8], ["o1", 6, 4]]);
  const badSplit = spawnSync(PY, ["-I", SPRITE, "tiles", path.join(dir, "split.png"), "--out", path.join(TMP, "tiles-bad"), "--tile", "8", "--split", "5=2x2"], { encoding: "utf8" });
  assert.notEqual(badSplit.status, 0, "a split of a missing object fails");

  // --iso: the 1.9:1 diamond becomes an exact 32x16 diamond (corners empty, centre filled); the block is scaled to 32 wide
  const io = run([path.join(dir, "iso.png"), "--out", path.join(TMP, "tiles-iso"), "--iso", "--tile", "32"]);
  assert.deepEqual(io.mode.flat, ["o0"]);
  const it = tilesOf(path.join(TMP, "tiles-iso"));
  assert.deepEqual([it[0].w, it[0].h], [32, 16]);
  assert.equal(it[1].w, 32);
  const px = spawnSync(PY, ["-I", "-c", "import sys, numpy as np; from PIL import Image; a = np.array(Image.open(sys.argv[1]).convert('RGBA')); print(int(a[0,0,3]), int(a[0,31,3]), int(a[15,0,3]), int(a[8,16,3]), int(a[8,1,3]), int(a[0,16,3]))", path.join(TMP, "tiles-iso", it[0].file)], { encoding: "utf8" });
  assert.equal(px.stdout.trim(), "0 0 0 255 255 255", `diamond corners empty, centre and tips filled: ${px.stdout.trim()}`);

  // rim: the flat fill passes, the one with a darker rim is listed in grid_when_repeated
  const fl = run([path.join(dir, "fills.png"), "--out", path.join(TMP, "tiles-fills"), "--grid", "2x1", "--tile", "16"]);
  assert.deepEqual(fl.repeats, { r0c0: "both", r0c1: "both" });
  assert.ok(Math.abs(fl.rim.r0c0) < 3, `flat fill rim ${fl.rim.r0c0}`);
  assert.ok(fl.rim.r0c1 < -6, `rimmed fill rim ${fl.rim.r0c1}`);
  assert.deepEqual(fl.grid_when_repeated, ["r0c1"]);

  // --period: props keep their own size (10x20 and 6x4 art px); without it, unsplit pieces are refused
  run([path.join(dir, "props.png"), "--out", path.join(TMP, "tiles-props"), "--period", "10"]);
  assert.deepEqual(tilesOf(path.join(TMP, "tiles-props")).map((t) => [t.w, t.h]), [[10, 20], [6, 4]]);
  const noPeriod = spawnSync(PY, ["-I", SPRITE, "tiles", path.join(dir, "props.png"), "--out", path.join(TMP, "tiles-props2"), "--tile", "16"], { encoding: "utf8" });
  assert.notEqual(noPeriod.status, 0, "unsplit pieces without --period fail instead of being squashed to N x N");
});

test("game-sprites: stepguide lifts alternate feet in the chosen rows and keeps the others", { skip: !hasPillow && "no Python with Pillow + NumPy" }, () => {
  // 2x2 sheet at 10 px per art pixel: row "front" and row "side", each sprite a body with two separate feet
  const make = `
import sys, numpy as np
from PIL import Image
P = 10
sheet = np.zeros((400, 400, 4), np.uint8)
for r in range(2):
    for c in range(2):
        a = np.zeros((18, 10, 4), np.uint8)
        a[0:13, 1:9] = (230, 120, 40, 255)
        a[13:18, 1:4] = (60, 140, 60, 255); a[13:18, 6:9] = (60, 140, 60, 255)
        big = np.kron(a, np.ones((P, P, 1), np.uint8))
        sheet[r * 200 + 10:r * 200 + 190, c * 200 + 50:c * 200 + 150] = big
Image.fromarray(sheet, "RGBA").save(sys.argv[1])
`;
  const sheet = path.join(TMP, "walk-sheet.png");
  const mk = spawnSync(PY, ["-I", "-c", make, sheet], { encoding: "utf8" });
  assert.equal(mk.status, 0, mk.stderr);
  const clean = path.join(TMP, "walk-clean");
  const c = spawnSync(PY, ["-I", SPRITE, "clean", sheet, "--cols", "2", "--rows", "2", "--out", clean, "--anims", "front,side", "--pixel", "10", "--colours", "8"], { encoding: "utf8" });
  assert.equal(c.status, 0, c.stderr);
  const guide = path.join(TMP, "guide.png");
  const g = spawnSync(PY, ["-I", SPRITE, "stepguide", clean, "--sheet", sheet, "--rows", "front", "--out", guide, "--lift", "3"], { encoding: "utf8" });
  assert.equal(g.status, 0, g.stderr);
  assert.deepEqual(JSON.parse(g.stdout).kept, ["side"]);
  // feet: lowest opaque row in the left and right halves of each guide cell in row 0; the "side" row is unchanged
  const probe = `
import sys, numpy as np
from PIL import Image
g = np.array(Image.open(sys.argv[1]).convert("RGBA")); s = np.array(Image.open(sys.argv[2]).convert("RGBA"))
out = []
for c in range(2):
    cell = g[0:200, c * 200:(c + 1) * 200, 3] > 0
    xs = np.nonzero(cell.any(0))[0]; mid = (xs.min() + xs.max()) / 2
    L = np.nonzero(cell[:, :int(mid)].any(1))[0].max(); R = np.nonzero(cell[:, int(mid) + 1:].any(1))[0].max()
    out.append(int(L - R))
print(out[0], out[1], int((g[200:400] != s[200:400]).any()))
`;
  const pr = spawnSync(PY, ["-I", "-c", probe, guide, sheet], { encoding: "utf8" });
  const [f1, f2, sideChanged] = pr.stdout.trim().split(" ").map(Number);
  assert.ok(f1 < 0, `frame 1: left foot lifted (left bottom above right): ${f1}`);
  assert.equal(f2, 0, "frame 2: both feet planted");
  assert.equal(sideChanged, 0, "the side row is copied unchanged");
  const bad = spawnSync(PY, ["-I", SPRITE, "stepguide", clean, "--sheet", sheet, "--rows", "back", "--out", guide], { encoding: "utf8" });
  assert.notEqual(bad.status, 0, "unknown animation rejected");
});

test("every skill's example input passes its endpoint's schema", () => {
  for (const skill of SKILLS) {
    for (const ep of skill.endpoints) {
      const r = runSync(["check", ep.id, "--input", JSON.stringify(ep.example)]);
      assert.equal(r.status, 0, `${ep.id}: ${r.stderr}`);
      assert.equal(JSON.parse(r.stdout).ok, true);
    }
  }
});

test("bad inputs are refused before anything is sent", () => {
  const cases = [
    ["meshy/v7.1/image-to-3d", { image_url: "https://x.example/a.png", enable_riging: true }, /did you mean "enable_rigging"/],
    ["meshy/v7.1/image-to-3d", { image_url: "https://x.example/a.png", skeleton_template: "blender" }, /skeleton_template: must be one of/],
    ["meshy/v7.1/text-to-3d", { enable_rigging: true }, /input\.prompt: required/],
    ["meshy/rigging/multi-animation", { model_url: "https://x.example/a.glb", animation_action_ids: ["walk"] }, /animation_action_ids\[0\]: must be integer/],
    ["google/nano-banana-3/dense-perception", { image_url: "https://x.example/a.png", task: "depth" }, /task: must be one of/],
    ["google/nano-banana-lite", { prompt: "x" }, /at least 3 characters/],
  ];
  for (const [id, input, re] of cases) {
    const r = runSync(["check", id, "--input", JSON.stringify(input)]);
    assert.equal(r.status, 2, `${id} should be refused`);
    assert.match(r.stderr, re);
  }
  const noKey = runSync(["run", "google/nano-banana-lite", "--input", JSON.stringify({ prompt: "a red apple" })]);
  assert.equal(noKey.status, 2);
  assert.match(noKey.stderr, /FAL_KEY is not set/);
});

test("the rigging skill lists the animation library fal accepts", () => {
  const lib = fs.readFileSync(path.join(PLUGIN, "skills", "meshy-rigging", "references", "animation-library.md"), "utf8");
  assert.match(lib, /\| 0 \| Idle \|/);
  const ids = [...lib.matchAll(/^\| (\d+) \|/gm)].map((m) => Number(m[1]));
  assert.ok(ids.length > 600, `${ids.length} clips`);
  assert.ok(Math.max(...ids) <= 696, "only IDs fal's schema accepts");
});

// ---------------------------------------------------------------------------
// fake fal: checks every request like fal's official client sends it
// ---------------------------------------------------------------------------

function fakeFal() {
  const seen = [];
  const uploaded = new Map();
  let polls = 0;
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      const url = new URL(req.url, "http://x");
      const base = `http://127.0.0.1:${server.address().port}`;
      seen.push({ method: req.method, path: url.pathname, query: url.search, auth: req.headers.authorization ?? null, type: req.headers["content-type"] ?? null, size: body.length });
      const json = (status, v, headers = {}) => {
        res.writeHead(status, { "content-type": "application/json", ...headers });
        res.end(JSON.stringify(v));
      };
      const api = url.pathname.startsWith("/queue/") || url.pathname.startsWith("/rest/");
      if (api && req.headers.authorization !== "Key test-key-123") return json(401, { detail: "bad key" });
      // queue
      if (req.method === "POST" && url.pathname === "/queue/meshy/v7.1/image-to-3d") {
        const input = JSON.parse(body.toString());
        if (!/^http/.test(input.image_url)) return json(422, { detail: "image_url must be a URL" });
        return json(200, { request_id: "req-1", status: "IN_QUEUE", status_url: "x", response_url: "y" });
      }
      if (req.method === "GET" && url.pathname === "/queue/meshy/v7.1/requests/req-1/status") {
        polls++;
        return json(200, polls < 2 ? { status: "IN_QUEUE", request_id: "req-1", queue_position: 3 } : polls < 3 ? { status: "IN_PROGRESS", request_id: "req-1", logs: [{ message: "texturing" }] } : { status: "COMPLETED", request_id: "req-1" });
      }
      if (req.method === "GET" && url.pathname === "/queue/meshy/v7.1/requests/req-1") {
        return json(200, {
          model_glb: { url: `${base}/files/model.glb`, content_type: "model/gltf-binary", file_name: "model.glb" },
          rigged_character_fbx: { url: `${base}/files/rig.fbx`, file_name: "rig.fbx" },
          thumbnail: { url: "data:image/png;base64," + Buffer.from("PNGDATA").toString("base64") },
          seed: 7,
        });
      }
      if (req.method === "PUT" && url.pathname === "/queue/meshy/v7.1/requests/req-1/cancel") return json(200, { status: "CANCELLATION_REQUESTED" });
      // storage
      if (req.method === "POST" && url.pathname === "/rest/storage/upload/initiate") {
        assert.equal(url.searchParams.get("storage_type"), "fal-cdn-v3");
        const b = JSON.parse(body.toString());
        return json(200, { upload_url: `${base}/put/${b.file_name}?sig=abc`, file_url: `${base}/cdn/${b.file_name}` });
      }
      if (req.method === "POST" && url.pathname === "/rest/storage/upload/initiate-multipart") {
        const b = JSON.parse(body.toString());
        return json(200, { upload_url: `${base}/mp/${b.file_name}?sig=abc`, file_url: `${base}/cdn/${b.file_name}` });
      }
      if (req.method === "PUT" && url.pathname.startsWith("/put/")) {
        uploaded.set(url.pathname, body);
        return json(200, {});
      }
      if (req.method === "PUT" && url.pathname.startsWith("/mp/")) {
        uploaded.set(url.pathname, body);
        return json(200, {}, { etag: `"etag-${url.pathname.split("/").pop()}"` });
      }
      if (req.method === "POST" && url.pathname.endsWith("/complete")) {
        uploaded.set(url.pathname, body);
        return json(200, {});
      }
      if (req.method === "GET" && url.pathname.startsWith("/files/")) {
        res.writeHead(200, { "content-type": "application/octet-stream" });
        return res.end(`bytes of ${url.pathname}`);
      }
      json(404, { detail: `fake fal: no route ${req.method} ${url.pathname}` });
    });
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      after(() => server.close());
      resolve({ seen, uploaded, env: { FAL_KEY: "test-key-123", FAL_QUEUE_URL: `${base}/queue`, FAL_REST_URL: `${base}/rest` } });
    }),
  );
}

test("run: uploads a local image, submits, polls, fetches the result and downloads every file", async () => {
  const fal = await fakeFal();
  const img = path.join(TMP, "hero.png");
  fs.writeFileSync(img, "fake png bytes");
  const out = path.join(TMP, "out");
  const r = await runAsync(["run", "meshy/v7.1/image-to-3d", "--input", JSON.stringify({ image_url: img, enable_rigging: true, skeleton_template: "mixamo" }), "--out", out], fal.env);
  assert.equal(r.status, 0, r.stderr);
  const result = JSON.parse(r.stdout);
  assert.equal(result.seed, 7);
  assert.deepEqual(result.downloaded.map((d) => path.basename(d.path)).sort(), ["model.glb", "rig.fbx", "thumbnail.png"]);
  assert.equal(fs.readFileSync(path.join(out, "model.glb"), "utf8"), "bytes of /files/model.glb");
  assert.equal(fs.readFileSync(path.join(out, "thumbnail.png"), "utf8"), "PNGDATA");
  assert.match(r.stderr, /in queue \(position 3\)/);
  assert.match(r.stderr, /\[fal\] texturing/);
  // The image went to fal's CDN first; the key went to fal's API only — never to the signed upload URL.
  assert.equal(fal.uploaded.get("/put/hero.png").toString(), "fake png bytes");
  const put = fal.seen.find((s) => s.path === "/put/hero.png");
  assert.equal(put.auth, null);
  assert.equal(put.type, "image/png");
  // Status / result drop the endpoint's sub-path (owner/alias), as fal's client does.
  assert.ok(fal.seen.some((s) => s.path === "/queue/meshy/v7.1/requests/req-1/status" && s.query === "?logs=1"));
  for (const s of fal.seen.filter((x) => x.path.startsWith("/queue/") || x.path.startsWith("/rest/"))) assert.equal(s.auth, "Key test-key-123");
  // Downloads carry no key either.
  for (const s of fal.seen.filter((x) => x.path.startsWith("/files/"))) assert.equal(s.auth, null);
});

test("submit + status + result + cancel for long 3D jobs", async () => {
  const fal = await fakeFal();
  const input = JSON.stringify({ image_url: "https://x.example/a.png" });
  const sub = await runAsync(["submit", "meshy/v7.1/image-to-3d", "--input", input], fal.env);
  assert.equal(sub.status, 0, sub.stderr);
  assert.equal(JSON.parse(sub.stdout).request_id, "req-1");
  const st = await runAsync(["status", "meshy/v7.1/image-to-3d", "req-1"], fal.env);
  assert.equal(JSON.parse(st.stdout).status, "IN_QUEUE");
  const res = await runAsync(["result", "meshy/v7.1/image-to-3d", "req-1"], fal.env);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(JSON.parse(res.stdout).model_glb.file_name, "model.glb");
  const c = await runAsync(["cancel", "meshy/v7.1/image-to-3d", "req-1"], fal.env);
  assert.equal(c.status, 0, c.stderr);
  assert.ok(fal.seen.some((s) => s.method === "PUT" && s.path === "/queue/meshy/v7.1/requests/req-1/cancel"));
});

test("a big file goes up in parts (initiate-multipart, numbered parts, complete with etags)", async () => {
  const fal = await fakeFal();
  const big = path.join(TMP, "big.glb");
  fs.writeFileSync(big, Buffer.alloc(2500, 7));
  const r = await runAsync(["upload", big], { ...fal.env, FAL_TEST_MULTIPART_THRESHOLD: "1000", FAL_TEST_CHUNK_SIZE: "1000" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(JSON.parse(r.stdout).url, /\/cdn\/big\.glb$/);
  assert.deepEqual([1, 2, 3].map((n) => fal.uploaded.get(`/mp/big.glb/${n}`)?.length), [1000, 1000, 500]);
  const done = JSON.parse(fal.uploaded.get("/mp/big.glb/complete").toString());
  assert.deepEqual(done.parts, [1, 2, 3].map((n) => ({ partNumber: n, etag: `"etag-${n}"` })));
  for (const s of fal.seen.filter((x) => x.path.startsWith("/mp/"))) assert.equal(s.auth, null);
});

test("fal's errors come back with fal's message, never the key", async () => {
  const fal = await fakeFal();
  const r = await runAsync(["run", "meshy/v7.1/image-to-3d", "--input", JSON.stringify({ image_url: "/no/such/file.png" })], fal.env);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /HTTP 422.*image_url must be a URL/);
  assert.doesNotMatch(r.stderr + r.stdout, /test-key-123/);
});

test("the build writes only fal-media's marketplace entry and keeps the other plugins", async () => {
  const { marketplaceJson } = await import("../tools/marketplace.mjs");
  const { PLUGIN, MARKETPLACE } = await import("../tools/catalog.mjs");
  const file = path.join(ROOT, ".claude-plugin", "marketplace.json");
  const now = fs.readFileSync(file, "utf8");
  // the committed file is what the build would write (no network needed for this part)
  assert.equal(marketplaceJson(now, PLUGIN, MARKETPLACE), now, "marketplace.json matches the build");
  // another plugin's entry survives a version bump, in its place; a missing fal-media entry is added first
  const other = { name: "other", description: "x", version: "9.9.9", source: "./plugins/other", category: "media" };
  const before = JSON.stringify({ plugins: [{ name: PLUGIN.name, version: "0.0.1" }, other] });
  const after = JSON.parse(marketplaceJson(before, { ...PLUGIN, version: "7.0.0" }, MARKETPLACE));
  assert.deepEqual(after.plugins.map((p) => [p.name, p.version]), [[PLUGIN.name, "7.0.0"], ["other", "9.9.9"]]);
  assert.deepEqual(after.plugins[1], other);
  const added = JSON.parse(marketplaceJson(JSON.stringify({ plugins: [other] }), PLUGIN, MARKETPLACE));
  assert.deepEqual(added.plugins.map((p) => p.name), [PLUGIN.name, "other"]);
});

// ---- devoreum-gen plugin: manifest, marketplace entry, and the dgen script against a fake service ----
test("devoreum-gen plugin is registered and carries no secrets", () => {
  const mk = JSON.parse(fs.readFileSync(path.join(ROOT, ".claude-plugin", "marketplace.json"), "utf8"));
  const entry = mk.plugins.find((p) => p.name === "devoreum-gen");
  assert.ok(entry, "marketplace entry");
  const dir = path.join(ROOT, entry.source);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, ".claude-plugin", "plugin.json"), "utf8"));
  assert.equal(manifest.name, "devoreum-gen");
  const md = fs.readFileSync(path.join(dir, "skills", "devoreum-gen", "SKILL.md"), "utf8");
  assert.match(md, /^---\nname: devoreum-gen\n/);
  const script = fs.readFileSync(path.join(dir, "scripts", "dgen.mjs"), "utf8");
  assert.match(script, /aethernum\.dev/, "default service URL is built in");
  assert.doesNotMatch(script + md, /127\.0\.0\.1|pm2 restart/, "no workspace-local details");
});

test("dgen sends the DGEN_KEY to DGEN_URL and reports 401 clearly", async () => {
  const seen = [];
  const srv = http.createServer((req, res) => {
    seen.push(req.headers["x-gen-key"]);
    if (req.headers["x-gen-key"] !== "k-good") { res.writeHead(401); return res.end('{"error":"unauthorized"}'); }
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ spend: { total: 1.5, today: 0.5, capTotal: 280, capDaily: 40, count: 3 }, models: {}, limits: {} }));
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${srv.address().port}`;
  const dgen = path.join(ROOT, "plugins", "devoreum-gen", "scripts", "dgen.mjs");
  const run = (key) => new Promise((resolve) => {
    const p = spawn(process.execPath, [dgen, "status"], { env: { PATH: process.env.PATH, HOME: TMP, DGEN_URL: url, DGEN_KEY: key, DGEN_KEY_FILE: path.join(TMP, "none") } });
    let err = ""; p.stderr.on("data", (c) => (err += c)); p.stdout.resume();
    p.on("close", (status) => resolve({ status, err }));
  });
  try {
    const bad = await run("bad-key-xyz");
    assert.equal(bad.status, 1);
    assert.match(bad.err, /unauthorized/);
    assert.doesNotMatch(bad.err, /bad-key-xyz/, "key is never printed");
    const good = await run("k-good");
    assert.equal(good.status, 0, good.err);
    assert.ok(seen.includes("k-good"));
  } finally { srv.close(); }
});
