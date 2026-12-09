#!/usr/bin/env node
// fal.mjs — run any fal.ai endpoint of this plugin from the shell. No dependencies (Node 18+).
//
//   node fal.mjs run    <endpoint-id> --input '<json>' [--out <dir>] [--timeout <s>]
//   node fal.mjs submit <endpoint-id> --input '<json>'
//   node fal.mjs status <endpoint-id> <request_id>
//   node fal.mjs result <endpoint-id> <request_id> [--out <dir>] [--timeout <s>]
//   node fal.mjs cancel <endpoint-id> <request_id>
//   node fal.mjs upload <local-file>
//   node fal.mjs schema <endpoint-id>
//   node fal.mjs check  <endpoint-id> --input '<json>'     (validate only; nothing is sent)
//
// --input takes JSON, @file.json, or - (stdin). A URL field (…_url, …_urls) may hold a local
// file path: it is uploaded to fal's CDN first. The input is checked against the endpoint's
// schema (skills/*/schemas/*.json, generated from fal's own API) before anything is spent.
//
// Credentials: FAL_KEY (or FAL_KEY_ID + FAL_KEY_SECRET), sent as `Authorization: Key …` —
// the same as fal's official client (@fal-ai/client). Never printed.
// Protocol (from @fal-ai/client 1.11.0):
//   submit  POST https://queue.fal.run/<endpoint-id>                       → { request_id, status_url, response_url }
//   status  GET  https://queue.fal.run/<owner>/<alias>/requests/<id>/status?logs=1
//   result  GET  https://queue.fal.run/<owner>/<alias>/requests/<id>
//   cancel  PUT  https://queue.fal.run/<owner>/<alias>/requests/<id>/cancel
//   upload  POST https://rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3 { content_type, file_name }
//           → { upload_url, file_url }, then PUT the bytes to upload_url (multipart above 90 MB).

import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Overridable for the plugin's own tests (a local fake fal) — not for normal use.
const QUEUE = (process.env.FAL_QUEUE_URL || "https://queue.fal.run").replace(/\/$/, "");
const REST = (process.env.FAL_REST_URL || "https://rest.fal.ai").replace(/\/$/, "");
// As @fal-ai/client; the tests shrink them (env) to exercise multipart without 90 MB files.
const MULTIPART_THRESHOLD = Number(process.env.FAL_TEST_MULTIPART_THRESHOLD) || 90 * 1024 * 1024;
const CHUNK = Number(process.env.FAL_TEST_CHUNK_SIZE) || 10 * 1024 * 1024;

class UsageError extends Error {}

const log = (...a) => process.stderr.write(a.join(" ") + "\n");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function credentials() {
  if (process.env.FAL_KEY) return process.env.FAL_KEY;
  if (process.env.FAL_KEY_ID && process.env.FAL_KEY_SECRET) return `${process.env.FAL_KEY_ID}:${process.env.FAL_KEY_SECRET}`;
  throw new UsageError(
    "FAL_KEY is not set. In Aethernum: Team page → Setup → Team variables → add FAL_KEY (Team provides). " +
      "Elsewhere: export FAL_KEY=<your key from https://fal.ai/dashboard/keys>.",
  );
}

/** A fal request; errors carry fal's message, never the key. */
async function falFetch(url, { method = "GET", body, headers = {}, raw = false, auth = true, timeoutMs = 120_000 } = {}) {
  // The key goes to fal's API only — never to a signed storage URL (as @fal-ai/client).
  const sendHeaders = { ...(auth ? { Authorization: `Key ${credentials()}` } : {}), ...(body !== undefined && !raw ? { "Content-Type": "application/json" } : {}), ...headers };
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetch(url, {
        method,
        headers: sendHeaders,
        body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (attempt < 4) {
        await sleep(1000 * 2 ** (attempt - 1));
        continue;
      }
      throw new Error(`${method} ${url}: ${err.message}`);
    }
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      await sleep(1000 * 2 ** (attempt - 1));
      continue;
    }
    const text = await res.text();
    let data;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!res.ok) {
      const detail = typeof data === "string" ? data : JSON.stringify(data?.detail ?? data);
      const err = new Error(`fal answered HTTP ${res.status} for ${method} ${url.replace(/\?.*$/, "")}: ${String(detail).slice(0, 4000)}`);
      err.status = res.status;
      err.body = data;
      throw err;
    }
    return { data, res };
  }
}

// ---------------------------------------------------------------------------
// schemas
// ---------------------------------------------------------------------------

function schemaFile(endpointId) {
  const name = endpointId.replaceAll("/", "__") + ".json";
  const skills = path.join(PLUGIN_ROOT, "skills");
  for (const skill of fs.readdirSync(skills)) {
    const f = path.join(skills, skill, "schemas", name);
    if (fs.existsSync(f)) return f;
  }
  // The older fal-ai/… ids of the rigging endpoints have the same schema.
  if (endpointId.startsWith("fal-ai/meshy/")) return schemaFile(endpointId.replace(/^fal-ai\//, ""));
  return null;
}

function loadSchema(endpointId) {
  const f = schemaFile(endpointId);
  return f ? JSON.parse(fs.readFileSync(f, "utf8")) : null;
}

function knownEndpoints() {
  const skills = path.join(PLUGIN_ROOT, "skills");
  return fs
    .readdirSync(skills)
    .flatMap((s) => (fs.existsSync(path.join(skills, s, "schemas")) ? fs.readdirSync(path.join(skills, s, "schemas")) : []))
    .map((f) => f.replace(/\.json$/, "").replaceAll("__", "/"))
    .sort();
}

const typeName = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v);

function typeMatches(t, v) {
  const actual = typeName(v);
  if (t === "number") return actual === "integer" || actual === "number";
  return t === actual;
}

/** Problems with `v` against JSON Schema `s` (the subset fal uses). [] = valid. */
export function validate(s, v, at = "input") {
  if (!s || typeof s !== "object" || Object.keys(s).length === 0) return [];
  const alts = s.anyOf ?? s.oneOf;
  if (alts) {
    const results = alts.map((a) => validate(a, v, at));
    if (results.some((r) => r.length === 0)) {
      // A matching alternative; still check this level's own keywords below.
    } else {
      const best = results.sort((a, b) => a.length - b.length)[0];
      const kinds = alts.map((a) => (a.enum ? `one of ${a.enum.map((e) => JSON.stringify(e)).join(", ")}` : a.type ?? (a.properties ? "object" : "value"))).join(" or ");
      return best.length === 1 && alts.length > 1 && alts.every((a) => a.type === "null" || a.enum || a.type) ? [`${at}: must be ${kinds} (got ${JSON.stringify(v)?.slice(0, 80)})`] : best;
    }
  }
  const out = [];
  if (s.const !== undefined && JSON.stringify(v) !== JSON.stringify(s.const)) out.push(`${at}: must be ${JSON.stringify(s.const)}`);
  if (s.enum && !s.enum.some((e) => JSON.stringify(e) === JSON.stringify(v))) {
    return [`${at}: must be one of ${s.enum.map((e) => JSON.stringify(e)).join(", ")} (got ${JSON.stringify(v)})`];
  }
  if (s.type) {
    const types = Array.isArray(s.type) ? s.type : [s.type];
    if (!types.some((t) => typeMatches(t, v))) return [`${at}: must be ${types.join(" or ")} (got ${typeName(v)})`];
  }
  if (typeof v === "number") {
    if (s.minimum !== undefined && v < s.minimum) out.push(`${at}: must be ≥ ${s.minimum}`);
    if (s.maximum !== undefined && v > s.maximum) out.push(`${at}: must be ≤ ${s.maximum}`);
    if (s.exclusiveMinimum !== undefined && v <= s.exclusiveMinimum) out.push(`${at}: must be > ${s.exclusiveMinimum}`);
    if (s.exclusiveMaximum !== undefined && v >= s.exclusiveMaximum) out.push(`${at}: must be < ${s.exclusiveMaximum}`);
  }
  if (typeof v === "string") {
    if (s.minLength !== undefined && v.length < s.minLength) out.push(`${at}: must be at least ${s.minLength} characters`);
    if (s.maxLength !== undefined && v.length > s.maxLength) out.push(`${at}: must be at most ${s.maxLength} characters (is ${v.length})`);
  }
  if (Array.isArray(v)) {
    if (s.minItems !== undefined && v.length < s.minItems) out.push(`${at}: needs at least ${s.minItems} items`);
    if (s.maxItems !== undefined && v.length > s.maxItems) out.push(`${at}: takes at most ${s.maxItems} items (has ${v.length})`);
    if (s.items) v.forEach((item, i) => out.push(...validate(s.items, item, `${at}[${i}]`)));
  }
  if (typeName(v) === "object" && s.properties) {
    for (const r of s.required ?? []) if (!(r in v)) out.push(`${at}.${r}: required`);
    for (const [k, val] of Object.entries(v)) {
      if (s.properties[k]) out.push(...validate(s.properties[k], val, `${at}.${k}`));
      else if (s.additionalProperties !== true && typeof s.additionalProperties !== "object") {
        const near = Object.keys(s.properties).find((p) => p.replace(/_/g, "") === k.replace(/_/g, "") || levenshtein(p, k) <= 2);
        out.push(`${at}.${k}: not a field of this endpoint${near ? ` — did you mean "${near}"?` : ""}`);
      }
    }
  }
  return out;
}

function levenshtein(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// ---------------------------------------------------------------------------
// uploads (local files → fal CDN)
// ---------------------------------------------------------------------------

const CONTENT_TYPES = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".avif": "image/avif", ".bmp": "image/bmp",
  ".svg": "image/svg+xml", ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".mkv": "video/x-matroska",
  ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".obj": "model/obj", ".fbx": "application/octet-stream", ".stl": "model/stl",
  ".usdz": "model/vnd.usdz+zip", ".zip": "application/zip", ".json": "application/json",
};

export async function upload(file) {
  const stat = await fsp.stat(file).catch(() => null);
  if (!stat?.isFile()) throw new UsageError(`not a file: ${file}`);
  const contentType = CONTENT_TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream";
  const fileName = path.basename(file);
  if (stat.size > MULTIPART_THRESHOLD) {
    const { data } = await falFetch(`${REST}/storage/upload/initiate-multipart?storage_type=fal-cdn-v3`, { method: "POST", body: { content_type: contentType, file_name: fileName } });
    const u = new URL(data.upload_url);
    const parts = [];
    const fh = await fsp.open(file, "r");
    try {
      for (let n = 1, off = 0; off < stat.size; n++, off += CHUNK) {
        const len = Math.min(CHUNK, stat.size - off);
        const buf = Buffer.alloc(len);
        await fh.read(buf, 0, len, off);
        const { res } = await falFetch(`${u.origin}${u.pathname}/${n}${u.search}`, { method: "PUT", body: buf, raw: true, auth: false, headers: { "Content-Type": contentType }, timeoutMs: 600_000 });
        const etag = res.headers.get("etag");
        if (!etag) throw new Error(`upload part ${n}: no etag`);
        parts.push({ partNumber: n, etag });
        log(`  uploaded part ${n} of ${Math.ceil(stat.size / CHUNK)}`);
      }
    } finally {
      await fh.close();
    }
    await falFetch(`${u.origin}${u.pathname}/complete${u.search}`, { method: "POST", body: { parts }, auth: false });
    return data.file_url;
  }
  const { data } = await falFetch(`${REST}/storage/upload/initiate?storage_type=fal-cdn-v3`, { method: "POST", body: { content_type: contentType, file_name: fileName } });
  await falFetch(data.upload_url, { method: "PUT", body: await fsp.readFile(file), raw: true, auth: false, headers: { "Content-Type": contentType }, timeoutMs: 600_000 });
  return data.file_url;
}

const isUrlField = (k) => /(^|_)urls?$/.test(k);
const looksLocal = (v) => typeof v === "string" && !/^(https?:|data:)/i.test(v) && v.length < 4096;

/** Local paths in URL fields → uploaded fal CDN URLs (dry: only list them). */
async function resolveLocalFiles(input, { dry = false } = {}) {
  const uploads = [];
  const one = async (v) => {
    if (!looksLocal(v)) return v;
    const file = path.resolve(v);
    if (!fs.existsSync(file)) return v; // left for the schema / fal to judge
    if (dry) {
      uploads.push(file);
      return `https://fal.media/(would upload ${path.basename(file)})`;
    }
    log(`uploading ${file} …`);
    const url = await upload(file);
    uploads.push(file);
    return url;
  };
  const walk = async (obj) => {
    for (const [k, v] of Object.entries(obj)) {
      if (isUrlField(k) && typeof v === "string") obj[k] = await one(v);
      else if (isUrlField(k) && Array.isArray(v)) obj[k] = await Promise.all(v.map(one));
      else if (v && typeof v === "object" && !Array.isArray(v)) await walk(v);
    }
  };
  await walk(input);
  return uploads;
}

// ---------------------------------------------------------------------------
// queue
// ---------------------------------------------------------------------------

/** owner/alias — the queue's status / result / cancel paths drop the endpoint's sub-path (as @fal-ai/client does). */
function appBase(endpointId) {
  const parts = endpointId.split("/");
  if (parts.length < 2) throw new UsageError(`endpoint id must look like owner/app[/path], got ${endpointId}`);
  const ns = ["workflows", "comfy"].includes(parts[0]);
  return ns ? parts.slice(0, 3).join("/") : parts.slice(0, 2).join("/");
}

async function submit(endpointId, input) {
  const { data } = await falFetch(`${QUEUE}/${endpointId}`, { method: "POST", body: input });
  if (!data?.request_id) throw new Error(`fal gave no request_id: ${JSON.stringify(data).slice(0, 500)}`);
  return data;
}

async function status(endpointId, requestId, logs = true) {
  const { data } = await falFetch(`${QUEUE}/${appBase(endpointId)}/requests/${encodeURIComponent(requestId)}/status?logs=${logs ? 1 : 0}`);
  return data;
}

async function waitResult(endpointId, requestId, timeoutSec) {
  const until = Date.now() + timeoutSec * 1000;
  let delay = 1000;
  let seenLogs = 0;
  let last = "";
  for (;;) {
    const st = await status(endpointId, requestId);
    const logs = Array.isArray(st.logs) ? st.logs : [];
    for (const l of logs.slice(seenLogs)) if (l?.message) log(`  [fal] ${l.message}`);
    seenLogs = logs.length;
    const line = st.status === "IN_QUEUE" ? `in queue${st.queue_position !== undefined ? ` (position ${st.queue_position})` : ""}` : st.status === "IN_PROGRESS" ? "running" : st.status;
    if (line !== last) log(`  ${line}`);
    last = line;
    if (st.status === "COMPLETED") break;
    if (Date.now() > until) throw new Error(`still ${st.status} after ${timeoutSec}s — fetch it later: result ${endpointId} ${requestId}`);
    await sleep(delay);
    delay = Math.min(delay * 1.5, 5000);
  }
  const { data } = await falFetch(`${QUEUE}/${appBase(endpointId)}/requests/${encodeURIComponent(requestId)}`);
  return data;
}

// ---------------------------------------------------------------------------
// downloads
// ---------------------------------------------------------------------------

const EXT = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/svg+xml": ".svg", "model/gltf-binary": ".glb", "video/mp4": ".mp4" };

/** Every file in a result (fal file objects and data URIs) → `dir`. Returns [{ field, url, path }]. */
async function downloadAll(result, dir) {
  await fsp.mkdir(dir, { recursive: true });
  const files = [];
  const used = new Set();
  const nameFor = (field, obj, url) => {
    let base = obj?.file_name || (() => {
      try {
        return decodeURIComponent(new URL(url).pathname.split("/").pop() || "");
      } catch {
        return "";
      }
    })();
    if (!base || base.length > 120) base = field.replace(/[^A-Za-z0-9_.-]+/g, "_");
    if (!path.extname(base) && obj?.content_type && EXT[obj.content_type]) base += EXT[obj.content_type];
    base = base.replace(/[\\/]/g, "_");
    let name = base;
    for (let i = 2; used.has(name); i++) name = `${path.parse(base).name}-${i}${path.parse(base).ext}`;
    used.add(name);
    return name;
  };
  const walk = async (node, field) => {
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) await walk(node[i], `${field}_${i}`);
      return;
    }
    if (typeof node === "string" && node.startsWith("data:")) {
      const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(node);
      if (!m) return;
      const name = nameFor(field, { content_type: m[1] }, "");
      const out = path.join(dir, path.extname(name) ? name : name + (EXT[m[1]] ?? ".bin"));
      await fsp.writeFile(out, m[2] ? Buffer.from(m[3], "base64") : decodeURIComponent(m[3]));
      files.push({ field, url: "(data URI)", path: out });
      return;
    }
    if (!node || typeof node !== "object") return;
    if (typeof node.url === "string" && /^(https?:|data:)/.test(node.url)) {
      if (node.url.startsWith("data:")) return walk(node.url, field);
      const out = path.join(dir, nameFor(field, node, node.url));
      const res = await fetch(node.url, { signal: AbortSignal.timeout(600_000) });
      if (!res.ok) throw new Error(`download ${node.url}: HTTP ${res.status}`);
      await fsp.writeFile(out, Buffer.from(await res.arrayBuffer()));
      files.push({ field, url: node.url, path: out });
    }
    for (const [k, v] of Object.entries(node)) if (k !== "url") await walk(v, field ? `${field}.${k}` : k);
  };
  await walk(result, "");
  return files;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const pos = [];
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, inline] = a.slice(2).split(/=(.*)/s);
      opt[k] = inline !== undefined ? inline : argv[i + 1] !== undefined && !argv[i + 1].startsWith("--") ? argv[++i] : true;
    } else pos.push(a);
  }
  return { pos, opt };
}

async function readInput(opt) {
  if (opt.input === undefined || opt.input === true) throw new UsageError("--input '<json>' is required (or --input @file.json, or --input - for stdin)");
  let text = String(opt.input);
  if (text === "-") text = await new Promise((r) => {
    let s = "";
    process.stdin.on("data", (c) => (s += c)).on("end", () => r(s));
  });
  else if (text.startsWith("@")) text = await fsp.readFile(text.slice(1), "utf8");
  try {
    const v = JSON.parse(text);
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("not an object");
    return v;
  } catch (err) {
    throw new UsageError(`--input is not a JSON object: ${err.message}`);
  }
}

async function checked(endpointId, opt, { dry = false } = {}) {
  if (!dry) credentials(); // no key: say so before uploading anything
  const input = await readInput(opt);
  const schema = loadSchema(endpointId);
  const uploads = await resolveLocalFiles(input, { dry });
  if (!schema) {
    log(`note: ${endpointId} has no bundled schema in this plugin — sending without a check.`);
    return { input, uploads };
  }
  const problems = validate(schema.input, input);
  if (problems.length) throw new UsageError(`input doesn't match ${endpointId}'s schema:\n  - ${problems.join("\n  - ")}\nSee: node fal.mjs schema ${endpointId}`);
  return { input, uploads };
}

async function finish(result, opt) {
  const out = { ...result };
  if (opt.out && opt.out !== true) out.downloaded = await downloadAll(result, path.resolve(String(opt.out)));
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
}

const USAGE = `usage: node fal.mjs <run|submit|status|result|cancel|upload|schema|check|list> …  (see the header of this file)`;

async function main() {
  const { pos, opt } = parseArgs(process.argv.slice(2));
  const [cmd, endpointId, requestId] = pos;
  const timeout = Number(opt.timeout) > 0 ? Number(opt.timeout) : 3600;
  switch (cmd) {
    case "run": {
      if (!endpointId) throw new UsageError(USAGE);
      const { input } = await checked(endpointId, opt);
      const q = await submit(endpointId, input);
      log(`submitted ${endpointId} — request ${q.request_id}`);
      return finish(await waitResult(endpointId, q.request_id, timeout), opt);
    }
    case "submit": {
      if (!endpointId) throw new UsageError(USAGE);
      const { input } = await checked(endpointId, opt);
      const q = await submit(endpointId, input);
      process.stdout.write(JSON.stringify({ endpoint_id: endpointId, request_id: q.request_id, status: q.status, next: `node fal.mjs result ${endpointId} ${q.request_id} --out <dir>` }, null, 2) + "\n");
      return;
    }
    case "status":
      if (!endpointId || !requestId) throw new UsageError(USAGE);
      process.stdout.write(JSON.stringify(await status(endpointId, requestId), null, 2) + "\n");
      return;
    case "result":
      if (!endpointId || !requestId) throw new UsageError(USAGE);
      return finish(await waitResult(endpointId, requestId, timeout), opt);
    case "cancel":
      if (!endpointId || !requestId) throw new UsageError(USAGE);
      await falFetch(`${QUEUE}/${appBase(endpointId)}/requests/${encodeURIComponent(requestId)}/cancel`, { method: "PUT" });
      process.stdout.write(JSON.stringify({ cancelled: requestId }) + "\n");
      return;
    case "upload":
      if (!endpointId) throw new UsageError("usage: node fal.mjs upload <local-file>");
      process.stdout.write(JSON.stringify({ url: await upload(endpointId) }) + "\n");
      return;
    case "schema": {
      const s = endpointId && loadSchema(endpointId);
      if (!s) throw new UsageError(`no bundled schema for ${endpointId ?? "(none)"}. Endpoints: ${knownEndpoints().join(", ")}`);
      process.stdout.write(JSON.stringify(s, null, 2) + "\n");
      return;
    }
    case "check": {
      if (!endpointId) throw new UsageError(USAGE);
      const { input, uploads } = await checked(endpointId, opt, { dry: true });
      process.stdout.write(JSON.stringify({ ok: true, endpoint_id: endpointId, would_upload: uploads, input }, null, 2) + "\n");
      return;
    }
    case "list":
      process.stdout.write(knownEndpoints().join("\n") + "\n");
      return;
    default:
      throw new UsageError(USAGE);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    log(err instanceof UsageError ? err.message : `error: ${err.message}`);
    process.exit(err instanceof UsageError ? 2 : 1);
  });
}
