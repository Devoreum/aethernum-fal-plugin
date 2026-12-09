// The plugin's own tests. No fal key, no network, nothing spent:
//   - every skill's example input passes its endpoint's schema (fal's, as generated)
//   - bad inputs are refused before anything is sent
//   - the whole fal protocol (submit / status / result / cancel / upload / multipart / downloads)
//     against a local fake fal that checks every request the way fal's official client sends it
//   - the generated files match the catalog (every endpoint has a schema + a SKILL.md section with fal's price)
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
