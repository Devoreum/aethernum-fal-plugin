#!/usr/bin/env node
// dgen — command-line client for the devoreum-gen service (Vertex AI on the $300 free-trial credit).
// No dependencies. Reads the access key from DGEN_KEY (or the file DGEN_KEY_FILE); never prints it.
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_URL = 'https://fda61114-c291-419a-93f0-9dd934293707-19321.aethernum.dev'; // Devoreum's hosted devoreum-gen service
const BASE = (process.env.DGEN_URL ?? DEFAULT_URL).replace(/\/$/, '');
const KEY_FILE = process.env.DGEN_KEY_FILE ?? '/root/.config/devoreum-gen/secret'; // owner's workspace only; everyone else uses DGEN_KEY
const KEY = process.env.DGEN_KEY ?? (fs.existsSync(KEY_FILE) ? fs.readFileSync(KEY_FILE, 'utf8').trim() : '');
const VIDEO = { lite: 'veo-3.1-lite-generate-001', fast: 'veo-3.1-fast-generate-001', full: 'veo-3.1-generate-001' };
const DEFAULT_MODEL = { image: 'gemini-3.1-flash-image' }; // gemini-2.5-flash-image is refused on the trial
const MAX_WAIT_MS = Number(process.env.DGEN_MAX_WAIT ?? 600) * 1000; // total time to wait out our rate limits

const HELP = `dgen — generate with devoreum-gen (spends the Google Cloud trial credit)

  dgen status                         spend, caps, rate limits, models (free)
  dgen video "<prompt>" [opts]        Veo video (.mp4)
  dgen image "<prompt>" [opts]        Gemini image (.png/.jpg)
  dgen music "<prompt>" [opts]        Lyria music (.wav, ~30 s)
  dgen text  "<prompt>" [opts]        Gemini text (printed)
  dgen job <id>                       show a job (JSON)
  dgen get <id> [-o out]              download a finished job's files (free)

options
  -o, --out <file|dir>    where to save (default: ./dgen-<id>.<ext>)
  -m, --model <name>      video: lite|fast|full or a full id; others: id from 'dgen status'
  --seconds 4|6|8         video length (default 4)
  --aspect <ratio>        video 16:9|9:16 (default 16:9); image 1:1|16:9|9:16|4:3|3:4
  --size <1K|2K|4K>       image resolution (Gemini 3 image models; default 1K)
  --res 720p|1080p        video resolution (default 720p)
  --audio                 video with sound
  --start <image>         video start frame (png/jpg/webp)
  --end <image>           video end frame (needs --start)
  --max-tokens <n>        text output limit (default 2048)
  --dry-run               print the worst-case cost and stop (free)
  --json                  machine-readable result on stdout

exit codes: 0 done · 1 error · 2 refused by Google (not charged) · 3 our caps/limits`;

function args(argv) {
  const o = { _: [] }; const alias = { o: 'out', m: 'model' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('-')) {
      const k = alias[a.replace(/^-+/, '')] ?? a.replace(/^-+/, '');
      if (['audio', 'dry-run', 'json', 'help', 'h'].includes(k)) o[k] = true; else o[k] = argv[++i];
    } else o._.push(a);
  }
  return o;
}
const die = (msg, code = 1) => { console.error('dgen: ' + msg); process.exit(code); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(p, opts = {}) {
  let r;
  try { r = await fetch(BASE + p, { ...opts, headers: { 'x-gen-key': KEY, 'Content-Type': 'application/json', ...(opts.headers ?? {}) } }); }
  catch { die(`service not reachable at ${BASE} — check DGEN_URL, or ask the owner whether the service is running`); }
  if (r.status === 401) die('unauthorized — DGEN_KEY is missing or wrong (ask the service owner for the access key and set it as DGEN_KEY)');
  return r;
}
async function json(p, opts) { const r = await api(p, opts); const d = await r.json().catch(() => ({})); return { r, d }; }

async function upload(file) {
  if (!fs.existsSync(file)) die('no such file: ' + file);
  const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }[path.extname(file).toLowerCase()];
  if (!mime) die('frame must be .png, .jpg or .webp: ' + file);
  const { r, d } = await json('/api/upload', { method: 'POST', body: JSON.stringify({ mime, b64: fs.readFileSync(file).toString('base64') }) });
  if (!r.ok) die('upload failed: ' + d.error);
  return d.id;
}

function estimate(models, b) {
  const p = models[b.kind]?.[b.model];
  if (p == null) die(`unknown model for ${b.kind}: ${b.model}\n  choose from: ${Object.keys(models[b.kind] ?? {}).join(', ')}`);
  return b.kind === 'video' ? p * b.seconds : b.kind === 'text' ? (b.prompt.length / 2 * p.in + b.maxOutputTokens * p.out) / 1e6 : b.imageSize === '4K' ? p * 1.5 : p;
}

async function save(e, o) {
  const saved = [];
  for (const [i, f] of (e.files ?? []).entries()) {
    const r = await api(f); const buf = Buffer.from(await r.arrayBuffer());
    let out = o.out ?? `dgen-${e.id}${e.files.length > 1 ? '-' + i : ''}${path.extname(f)}`;
    if (o.out && (fs.existsSync(o.out) && fs.statSync(o.out).isDirectory() || o.out.endsWith('/'))) out = path.join(o.out, path.basename(f));
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.writeFileSync(out, buf); saved.push(path.resolve(out));
  }
  return saved;
}

async function generate(kind, o) {
  const prompt = o._.slice(1).join(' ').trim();
  if (!prompt) die(`usage: dgen ${kind} "<prompt>" [options]`);
  const { d: status } = await json('/api/status');
  const models = status.models;
  if (!models[kind]) die(`kind not available: ${kind}`);
  let model = o.model ?? DEFAULT_MODEL[kind] ?? Object.keys(models[kind])[0];
  if (kind === 'video') model = VIDEO[model] ?? model;
  const b = { kind, model, prompt };
  if (kind === 'video') {
    b.seconds = Number(o.seconds ?? 4); b.aspectRatio = o.aspect ?? '16:9'; b.resolution = o.res ?? '720p'; b.audio = !!o.audio;
    if (o.end && !o.start) die('--end needs --start');
  }
  if (kind === 'image') { b.aspectRatio = o.aspect ?? '1:1'; if (o.size) b.imageSize = String(o.size).toUpperCase(); }
  if (kind === 'text') b.maxOutputTokens = Number(o['max-tokens'] ?? 2048);
  const est = estimate(models, b);
  const left = status.spend.capTotal - status.spend.total, today = status.spend.capDaily - status.spend.today;
  console.error(`dgen: ${kind} · ${model} · worst case $${est.toFixed(est < 0.1 ? 4 : 2)} · cap left $${left.toFixed(2)} (today $${today.toFixed(2)})`);
  if (o['dry-run']) return;
  if (o.start) b.startFrame = await upload(o.start);
  if (o.end) b.endFrame = await upload(o.end);

  // send; on our rate limiter's 429 wait Retry-After and try again (never hammers Google)
  const t0 = Date.now(); let job;
  for (;;) {
    const { r, d } = await json('/api/generate', { method: 'POST', body: JSON.stringify(b) });
    if (r.status === 202) { job = d.id; break; }
    if (r.status === 429) {
      const wait = ((d.retryAfter ?? 15) + 1) * 1000;
      if (Date.now() - t0 + wait > MAX_WAIT_MS) die(`still rate-limited after ${Math.round((Date.now() - t0) / 1000)}s: ${d.error}`, 3);
      console.error(`dgen: ${d.error} — waiting ${Math.round(wait / 1000)}s`); await sleep(wait); continue;
    }
    die(d.error ?? `HTTP ${r.status}`, /cap reached/i.test(d.error ?? '') ? 3 : 1);
  }
  console.error(`dgen: job ${job} sent, waiting…`);
  let e;
  for (;;) { await sleep(kind === 'video' ? 5000 : 2000); ({ d: e } = await json('/api/jobs/' + job)); if (e.status !== 'running') break; }
  if (e.status === 'error') {
    const refused = /billing account|permission|denied|not allowed|safety|filtered/i.test(e.error ?? '') && !e.cost;
    if (o.json) console.log(JSON.stringify(e));
    die(`${refused ? 'refused by Google (not charged)' : 'failed'}: ${e.error}${refused ? '' : ` · cost kept $${e.cost}`}`, refused ? 2 : 1);
  }
  const saved = await save(e, o);
  if (o.json) { console.log(JSON.stringify({ ...e, saved })); return; }
  if (e.text) console.log(e.text);
  for (const s of saved) console.log(s);
  console.error(`dgen: done · job ${job} · cost $${e.cost}`);
}

const o = args(process.argv.slice(2)); const cmd = o._[0];
if (!cmd || o.help || o.h) { console.log(HELP); process.exit(0); }
if (!KEY) die('no access key: set DGEN_KEY (ask the service owner for it)');
if (cmd === 'status') {
  const { d } = await json('/api/status');
  if (o.json) { console.log(JSON.stringify(d)); process.exit(0); }
  const s = d.spend;
  console.log(`spent $${s.total.toFixed(2)} of $${s.capTotal} cap · today $${s.today.toFixed(2)} / $${s.capDaily} · ${s.count} jobs`);
  for (const [k, l] of Object.entries(d.limits ?? {})) console.log(`${k.padEnd(6)} ${l.lastMin}/${l.perMin} per min · ${l.today}/${l.perDay} today${l.cooldownSec ? ` · paused ${l.cooldownSec}s` : ''}`);
  for (const [k, m] of Object.entries(d.models)) console.log(`${k.padEnd(6)} ${Object.entries(m).map(([n, p]) => `${n} (${typeof p === 'object' ? `$${p.in}/$${p.out} per M tok` : k === 'video' ? `$${p}/s` : `$${p}`})`).join(', ')}`);
} else if (cmd === 'get') { const { r, d } = await json('/api/jobs/' + o._[1]); if (!r.ok) die(d.error ?? 'not found'); if (d.text) console.log(d.text); for (const f of await save(d, o)) console.log(f); }
else if (cmd === 'job') { const { d } = await json('/api/jobs/' + o._[1]); console.log(JSON.stringify(d, null, 1)); }
else if (['video', 'image', 'music', 'text'].includes(cmd)) await generate(cmd, o);
else die('unknown command: ' + cmd + '\n\n' + HELP);
