#!/usr/bin/env node
// Builds the plugin's skills from fal's own API — never from memory or the web:
//
//   https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=<id>   each endpoint's OpenAPI spec
//   https://api.fal.ai/v1/models?endpoint_id=<id>                   its name, category, status
//   https://fal.ai/models/<id>/llms.txt                             its price (the "## Pricing" section)
//   https://docs.meshy.ai/en/api/animation-library                  the animation IDs fal's rigging schema links
//
// Writes, per skill in tools/catalog.mjs:
//   plugins/fal-media/skills/<skill>/SKILL.md                 when to use it, how to run it, every field
//   plugins/fal-media/skills/<skill>/schemas/<endpoint>.json  fal's input + output JSON Schema, as fal gives it
// and plugins/fal-media/skills/meshy-rigging/references/animation-library.md
// plus, where the catalog names one, the hand-written guide in tools/guides/.
//
// Usage: node tools/build-skills.mjs            (re-fetch everything and rewrite)
//        node tools/build-skills.mjs --check    (exit 1 if anything fal returns now differs from the repo)

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SKILLS, PLUGIN, MARKETPLACE, ANIMATION_LIBRARY_URL } from "./catalog.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN_DIR = path.join(ROOT, "plugins", PLUGIN.name);
const SKILLS_DIR = path.join(PLUGIN_DIR, "skills");
const CHECK = process.argv.includes("--check");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchOk(url) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (res.ok) {
      await sleep(400); // fal rate-limits its public model list
      return res;
    }
    if (attempt >= 6 || (res.status !== 429 && res.status < 500)) throw new Error(`${url} → HTTP ${res.status}`);
    const wait = Number(res.headers.get("retry-after")) * 1000 || 2000 * 2 ** (attempt - 1);
    await sleep(Math.min(wait, 30_000));
  }
}
const getJson = async (url) => (await fetchOk(url)).json();
const getText = async (url) => (await fetchOk(url)).text();

const fileName = (id) => id.replaceAll("/", "__") + ".json";

// ---------------------------------------------------------------------------
// fal's spec → a self-contained input / output schema
// ---------------------------------------------------------------------------

/** Inline every #/components/schemas ref (fal's specs have no cycles; guard anyway). */
function inline(node, defs, seen = new Set()) {
  if (Array.isArray(node)) return node.map((n) => inline(n, defs, seen));
  if (!node || typeof node !== "object") return node;
  if (typeof node.$ref === "string") {
    const name = node.$ref.replace("#/components/schemas/", "");
    if (seen.has(name)) return { description: `(recursive ${name})` };
    const target = defs[name];
    if (!target) throw new Error(`unknown $ref ${node.$ref}`);
    const { $ref, ...rest } = node;
    return { ...inline(target, defs, new Set([...seen, name])), ...inline(rest, defs, seen) };
  }
  return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, inline(v, defs, seen)]));
}

/**
 * fal returns the same fields in a different order from one fetch to the next:
 * put them in fal's own display order (x-fal-order-properties), the rest by
 * name, so the files only change when fal's schema does.
 */
function canonical(node) {
  if (Array.isArray(node)) return node.map(canonical);
  if (!node || typeof node !== "object") return node;
  const out = {};
  for (const k of Object.keys(node).sort()) out[k] = canonical(node[k]);
  if (out.properties && typeof out.properties === "object" && !Array.isArray(out.properties)) {
    const order = Array.isArray(out["x-fal-order-properties"]) ? out["x-fal-order-properties"] : [];
    const keys = [...order.filter((k) => k in out.properties), ...Object.keys(out.properties).filter((k) => !order.includes(k)).sort()];
    out.properties = Object.fromEntries(keys.map((k) => [k, out.properties[k]]));
  }
  if (Array.isArray(out.required)) out.required = [...out.required].sort();
  return out;
}

function endpointSchemas(id, spec) {
  const defs = spec.components?.schemas ?? {};
  const submitPath = Object.keys(spec.paths ?? {}).find((p) => !p.includes("/requests/") && spec.paths[p].post);
  if (!submitPath) throw new Error(`${id}: no submit path in fal's spec`);
  const post = spec.paths[submitPath].post;
  const inRef = post.requestBody?.content?.["application/json"]?.schema;
  const resultPath = Object.keys(spec.paths).find((p) => /\/requests\/\{request_id\}$/.test(p));
  const outRef = resultPath && spec.paths[resultPath].get?.responses?.["200"]?.content?.["application/json"]?.schema;
  if (!inRef || !outRef) throw new Error(`${id}: input or output schema missing in fal's spec`);
  return {
    server: spec.servers?.[0]?.url ?? null,
    submitPath,
    input: canonical(inline(inRef, defs)),
    output: canonical(inline(outRef, defs)),
  };
}

// ---------------------------------------------------------------------------
// fal's price → one line per endpoint, and a cost table for token-billed models
// ---------------------------------------------------------------------------

/** The "## Pricing" section of an endpoint's llms.txt on fal, as one line. */
function falPrice(id, llms) {
  const lines = llms.split("\n");
  const start = lines.findIndex((l) => l.trim() === "## Pricing");
  if (start < 0) throw new Error(`${id}: no "## Pricing" section on fal's model page`);
  const out = [];
  for (const l of lines.slice(start + 1)) {
    if (l.startsWith("## ")) break;
    const t = l.trim().replace(/^[-*]\s+/, "").replace(/^\*\*Price\*\*:\s*/, "");
    if (t && !t.startsWith("For more details, see")) out.push(t);
  }
  if (!out.length) throw new Error(`${id}: empty "## Pricing" section on fal's model page`);
  return out.join(" ");
}

/** fal's output image token rate (USD per 1M tokens), from its price text; null if not stated. */
function imageOutputRate(price) {
  const m =
    price.match(/Image tokens \(per 1M\):\s*\*\*\$[\d.]+\*\* input,\s*\*\*\$([\d.]+)\*\* output/i) ??
    price.match(/output image tokens cost \$([\d.]+) per million/i);
  return m ? Number(m[1]) : null;
}

function costTable(skill, built) {
  const rates = [...new Set(built.map((b) => imageOutputRate(b.price)).filter((r) => r !== null))];
  if (rates.length !== 1) throw new Error(`${skill.name}: expected one output image token rate in fal's prices, found ${rates.length ? rates.join(", ") : "none"}`);
  const [rate] = rates;
  const head = "| `resolution` | Output image tokens | About, per image on fal |\n|---|---|---|";
  const body = Object.entries(skill.imageTokens)
    .map(([tier, tokens]) => `| ${tier} | ${tokens.toLocaleString("en-US")} | $${((tokens * rate) / 1e6).toFixed(3)} |`)
    .join("\n");
  return `${head}\n${body}\n\nTokens per tier are Google's (Nano Banana 3 model spec); the price is fal's output image rate, $${rate} per 1M tokens.`;
}

// ---------------------------------------------------------------------------
// schema → readable field list
// ---------------------------------------------------------------------------

function typeOf(s) {
  if (!s || typeof s !== "object") return "any";
  if (s.anyOf || s.oneOf) {
    const parts = (s.anyOf ?? s.oneOf).filter((x) => x.type !== "null").map(typeOf);
    const nullable = (s.anyOf ?? s.oneOf).some((x) => x.type === "null");
    return [...new Set(parts)].join(" | ") + (nullable ? " | null" : "");
  }
  if (s.enum) return s.enum.map((v) => JSON.stringify(v)).join(" | ");
  if (s.const !== undefined) return JSON.stringify(s.const);
  if (s.type === "array") return `${typeOf(s.items)}[]`;
  if (s.type === "object" && s.properties) return s.title ? `object (${s.title})` : "object";
  if (Array.isArray(s.type)) return s.type.join(" | ");
  return s.type ?? (s.properties ? "object" : "any");
}

function limits(s) {
  const out = [];
  const pick = (x) => {
    if (!x || typeof x !== "object") return;
    for (const [k, label] of [["minimum", "min"], ["maximum", "max"], ["exclusiveMinimum", "> "], ["exclusiveMaximum", "< "], ["minLength", "min length"], ["maxLength", "max length"], ["minItems", "min items"], ["maxItems", "max items"]]) {
      if (x[k] !== undefined) out.push(label.endsWith(" ") ? `${label}${x[k]}` : `${label} ${x[k]}`);
    }
  };
  pick(s);
  for (const x of s?.anyOf ?? s?.oneOf ?? []) pick(x);
  if (s?.type === "array") pick(s.items);
  return out;
}

const cell = (t) => String(t ?? "").replace(/\s+/g, " ").replace(/\|/g, "\\|").trim();

/** Rows for every field, nested objects as `parent.child` (arrays of objects as `parent[].child`). */
function rows(schema, required = [], prefix = "", depth = 0) {
  const props = schema?.properties ?? {};
  const order = schema?.["x-fal-order-properties"] ?? Object.keys(props);
  const keys = [...order.filter((k) => props[k]), ...Object.keys(props).filter((k) => !order.includes(k))];
  const out = [];
  for (const k of keys) {
    const f = props[k];
    const name = prefix + k;
    const lim = limits(f);
    out.push({
      name,
      type: typeOf(f),
      required: required.includes(k),
      def: f.default !== undefined ? JSON.stringify(f.default) : "",
      desc: [f.description ?? "", lim.length ? `(${lim.join(", ")})` : "", f.examples?.length ? `Example: \`${JSON.stringify(f.examples[0])}\`` : ""].filter(Boolean).join(" "),
    });
    if (depth < 3) {
      const variants = [f, ...(f.anyOf ?? f.oneOf ?? [])];
      for (const v of variants) {
        // fal's File / Image shapes are described once per skill (see fileShapes), not under every field.
        if (v?.type === "object" && v.properties && !isFileShape(v)) out.push(...rows(v, v.required ?? [], `${name}.`, depth + 1));
        if (v?.type === "array" && v.items?.properties && !isFileShape(v.items)) out.push(...rows(v.items, v.items.required ?? [], `${name}[].`, depth + 1));
      }
    }
  }
  return out;
}

/** fal's file objects: { url, content_type, file_name, file_size, … } — titled File / Image / ImageFile / VideoFile. */
function isFileShape(v) {
  const keys = Object.keys(v?.properties ?? {});
  return keys.includes("url") && keys.includes("content_type") && keys.every((k) => ["url", "content_type", "file_name", "file_size", "file_data", "width", "height"].includes(k));
}

/** Every distinct file shape the skill's outputs use, by title, as one table each. */
function fileShapes(schemas) {
  const found = new Map();
  const walk = (n) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n !== "object") return;
    if (n.type === "object" && isFileShape(n)) {
      const title = n.title ?? "File";
      if (!found.has(title)) found.set(title, n);
    }
    for (const v of Object.values(n)) walk(v);
  };
  schemas.forEach(walk);
  return [...found].map(([title, shape]) => `### \`${title}\`\n\n${table(rows(shape, shape.required ?? []), false)}\n`);
}

function table(list, withRequired) {
  const head = withRequired ? "| Field | Type | Required | Default | Description |\n|---|---|---|---|---|" : "| Field | Type | Description |\n|---|---|---|";
  const body = list
    .map((r) => (withRequired ? `| \`${r.name}\` | ${cell(r.type)} | ${r.required ? "**yes**" : ""} | ${cell(r.def)} | ${cell(r.desc)} |` : `| \`${r.name}\` | ${cell(r.type)} | ${cell(r.desc)} |`))
    .join("\n");
  return `${head}\n${body}`;
}

// ---------------------------------------------------------------------------
// SKILL.md
// ---------------------------------------------------------------------------

const RUN = "node \"${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs\"";

function skillMd(skill, built, guide) {
  const fm = `---\nname: ${skill.name}\ndescription: ${JSON.stringify(skill.description)}\n---\n`;
  const lines = [fm, `# ${skill.title}`, "", "Generated from fal's own API (`tools/build-skills.mjs`) — field lists and `schemas/*.json` are fal's schemas as fal publishes them.", ""];
  lines.push("## When to use which endpoint", "", ...skill.when.map((w) => `- ${w}`), "");
  if (guide) {
    if (guide.includes("{{cost-table}}") && !skill.imageTokens) throw new Error(`${skill.name}: guide has {{cost-table}} but the catalog gives no imageTokens`);
    lines.push(guide.replace("{{cost-table}}", () => costTable(skill, built)).trim(), "");
  }
  lines.push(
    "## How to run",
    "",
    "Every call goes through the plugin's script. It needs `FAL_KEY` in the environment (a team variable in Aethernum: Team page → Setup → Team variables) and checks your input against the endpoint's schema before it spends anything.",
    "",
    "```bash",
    `${RUN} run <endpoint-id> --input '<json>' [--out <dir>]      # submit, wait, print the result JSON`,
    `${RUN} submit <endpoint-id> --input '<json>'                  # start a long job, print its request_id`,
    `${RUN} status <endpoint-id> <request_id>                      # IN_QUEUE / IN_PROGRESS / COMPLETED`,
    `${RUN} result <endpoint-id> <request_id> [--out <dir>]        # wait for it and print the result`,
    `${RUN} upload <local-file>                                   # put a local file on fal's CDN, print its URL`,
    `${RUN} schema <endpoint-id>                                   # print the input/output schema`,
    "```",
    "",
    "- `--input` also takes `@file.json`.",
    "- Any input field that takes a URL (`image_url`, `image_urls`, `model_url`, `video_url`, …) may be given a local file path instead; the script uploads it to fal first.",
    "- `--out <dir>` downloads every file in the result (images, GLB/FBX/OBJ/USDZ, textures, animations) into that folder and prints the local paths too.",
    "- Never print or echo `FAL_KEY`.",
    "",
  );
  const shapes = fileShapes(built.flatMap(({ s }) => [s.input, s.output]));
  if (shapes.length) {
    lines.push(
      "## File objects",
      "",
      "Fields typed `object (File)`, `object (Image)` and so on below are fal file objects with these fields (download from `url`):",
      "",
      ...shapes,
    );
  }
  for (const { ep, s, meta, price } of built) {
    lines.push(`## \`${ep.id}\``, "");
    if (meta?.display_name || meta?.description) lines.push(`**${meta.display_name ?? ep.id}**${meta.category ? ` · ${meta.category}` : ""}${meta.description ? ` — ${meta.description}` : ""}`, "");
    lines.push(`**Price** (fal's model page): ${price}`, "");
    lines.push("Example:", "", "```bash", `${RUN} ${ep.id.startsWith("meshy/") ? "submit" : "run"} ${ep.id} --input '${JSON.stringify(ep.example)}'`, "```", "");
    lines.push("### Input", "", table(rows(s.input, s.input.required ?? []), true), "");
    lines.push("### Output", "", table(rows(s.output, s.output.required ?? []), false), "");
    lines.push(`Full JSON Schema: \`schemas/${fileName(ep.id)}\` (input and output, exactly as fal publishes them).`, "");
  }
  if (skill.name === "meshy-rigging") {
    lines.push("## Animation library", "", "`references/animation-library.md` lists every animation ID fal's `animation_action_ids` accepts (0–696), with name and category, from Meshy's animation library. Read it and pick IDs by name — never guess an ID.", "");
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Meshy animation library (the page fal's rigging schema links)
// ---------------------------------------------------------------------------

async function animationLibrary(maxId) {
  const res = await fetch(ANIMATION_LIBRARY_URL, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${ANIMATION_LIBRARY_URL} → HTTP ${res.status}`);
  const html = await res.text();
  const strip = (t) =>
    t.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').trim();
  const out = [];
  for (const row of html.match(/<tr>[\s\S]*?<\/tr>/g) ?? []) {
    const tds = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => strip(m[1]));
    if (tds.length >= 4 && /^\d+$/.test(tds[0])) out.push({ id: Number(tds[0]), name: tds[1], category: tds[2], subcategory: tds[3] });
  }
  if (out.length < 100) throw new Error(`animation library: only ${out.length} rows parsed — the page changed`);
  const usable = out.filter((a) => a.id <= maxId).sort((a, b) => a.id - b.id);
  const byCat = new Map();
  for (const a of usable) byCat.set(a.category, [...(byCat.get(a.category) ?? []), a]);
  const lines = [
    "# Meshy animation library",
    "",
    `Every animation ID fal's \`animation_action_ids\` accepts (0–${maxId}), from ${ANIMATION_LIBRARY_URL}. Generated by tools/build-skills.mjs.`,
    "",
    `${usable.length} clips. Meshy's page lists ${out.length - usable.length} more (IDs above ${maxId}, mostly animals) that fal's schema does not accept.`,
    "",
    "Use with `meshy/rigging` (`animation_action_id`, one clip) or `meshy/rigging/multi-animation` (`animation_action_ids`, 1–10 clips), and with the rigging fields of Meshy 7.1 / 7.5 generation where an animation preset is taken.",
    "",
  ];
  for (const [cat, list] of byCat) {
    lines.push(`## ${cat} (${list.length})`, "", "| ID | Name | Subcategory |", "|---|---|---|", ...list.map((a) => `| ${a.id} | ${cell(a.name)} | ${cell(a.subcategory)} |`), "");
  }
  return { md: lines.join("\n"), count: usable.length };
}

// ---------------------------------------------------------------------------

async function main() {
  const files = new Map();
  let maxAnimId = null;
  for (const skill of SKILLS) {
    if (skill.handwritten) continue; // a workflow skill, kept as written in the plugin
    const built = [];
    for (const ep of skill.endpoints) {
      const spec = await getJson(`https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=${encodeURIComponent(ep.id)}`);
      const s = endpointSchemas(ep.id, spec);
      const list = await getJson(`https://api.fal.ai/v1/models?endpoint_id=${encodeURIComponent(ep.id)}`);
      const meta = list.models?.find((m) => m.endpoint_id === ep.id)?.metadata ?? null;
      if (meta?.status && meta.status !== "active") console.warn(`warning: ${ep.id} is ${meta.status} on fal`);
      const price = falPrice(ep.id, await getText(`https://fal.ai/models/${ep.id}/llms.txt`));
      const ids = s.input.properties?.animation_action_ids?.description?.match(/\[0,\s*(\d+)\]/);
      if (ids) maxAnimId = Number(ids[1]);
      built.push({ ep, s, meta, price });
      files.set(
        path.join(SKILLS_DIR, skill.name, "schemas", fileName(ep.id)),
        JSON.stringify({ endpoint_id: ep.id, server: s.server, submit_path: s.submitPath, input: s.input, output: s.output }, null, 2) + "\n",
      );
      process.stderr.write(`  ${ep.id}\n`);
    }
    const guide = skill.guide ? await fs.readFile(path.join(ROOT, "tools", "guides", skill.guide), "utf8") : null;
    files.set(path.join(SKILLS_DIR, skill.name, "SKILL.md"), skillMd(skill, built, guide) + "\n");
  }
  if (maxAnimId === null) throw new Error("fal's rigging schema no longer states the animation ID range");
  const anim = await animationLibrary(maxAnimId);
  files.set(path.join(SKILLS_DIR, "meshy-rigging", "references", "animation-library.md"), anim.md + "\n");

  files.set(
    path.join(PLUGIN_DIR, ".claude-plugin", "plugin.json"),
    JSON.stringify({ name: PLUGIN.name, description: PLUGIN.description, version: PLUGIN.version, author: MARKETPLACE.owner }, null, 2) + "\n",
  );
  files.set(
    path.join(ROOT, ".claude-plugin", "marketplace.json"),
    JSON.stringify(
      {
        $schema: "https://anthropic.com/claude-code/marketplace.schema.json",
        name: MARKETPLACE.name,
        description: MARKETPLACE.description,
        owner: MARKETPLACE.owner,
        plugins: [{ name: PLUGIN.name, description: PLUGIN.description, version: PLUGIN.version, source: `./plugins/${PLUGIN.name}`, category: "media" }],
      },
      null,
      2,
    ) + "\n",
  );

  let differs = 0;
  for (const [file, body] of files) {
    let now = null;
    try {
      now = await fs.readFile(file, "utf8");
    } catch {}
    if (now === body) continue;
    differs++;
    if (CHECK) console.log(`differs: ${path.relative(ROOT, file)}`);
    else {
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, body);
    }
  }
  if (!CHECK) {
    // Remove generated files no longer produced (an endpoint dropped from the catalog).
    const keep = new Set(files.keys());
    for (const skill of await fs.readdir(SKILLS_DIR)) {
      if (SKILLS.some((s) => s.name === skill && s.handwritten)) continue;
      for (const sub of ["schemas", "references"]) {
        const dir = path.join(SKILLS_DIR, skill, sub);
        for (const f of await fs.readdir(dir).catch(() => [])) if (!keep.has(path.join(dir, f))) await fs.rm(path.join(dir, f));
      }
      if (!SKILLS.some((s) => s.name === skill)) await fs.rm(path.join(SKILLS_DIR, skill), { recursive: true });
    }
  }
  console.log(`${files.size} files, ${differs} ${CHECK ? "differ from fal now" : "written"}; ${anim.count} animation clips (0–${maxAnimId}).`);
  if (CHECK && differs) process.exit(1);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
