# Devoreum fal plugin marketplace

Two Claude Code plugins: **`fal-media@devoreum-fal`** runs fal.ai image and 3D models, and **`devoreum-gen@devoreum-fal`** generates video, music, images and text through Devoreum's hosted devoreum-gen service (see [devoreum-gen](#devoreum-gen) below).

Each skill has every input and output field of its endpoints, taken from fal's own API, plus fal's JSON Schemas and fal's price for each endpoint. The Nano Banana 3 skills also have a guide (`tools/guides/`): what a call costs at each resolution, how to use the model's features, and what fal doesn't offer. One script runs any of them.

| Skill | fal endpoints |
|---|---|
| `nano-banana-3` | `google/nano-banana-3`, `google/nano-banana-3/edit` |
| `nano-banana-3-tools` | `google/nano-banana-3/` + `upsample`, `svg-layering`, `segment`, `layer-decomposition`, `dense-perception`, `video-to-image` |
| `game-sprites` | a tested workflow on `google/nano-banana-3` + `/edit`: animated sprite sheets cleaned into game-ready frames, platformer / top-down / isometric tilesets cut into exact tiles, 4-direction walks, cutout characters and parallax layers (`scripts/sprite_sheet.py`, Python + Pillow + NumPy), and sprite stacking with [danielwh2/sprite-stacking](https://github.com/danielwh2/sprite-stacking) |
| `nano-banana-lite` | `google/nano-banana-lite`, `google/nano-banana-lite/edit` (Gemini 3.1 Flash Lite Image) |
| `seedream-5-lite` | `bytedance/seedream/v5/lite/text-to-image`, `bytedance/seedream/v5/lite/edit` |
| `meshy-7-1` | `meshy/v7.1/text-to-3d`, `meshy/v7.1/image-to-3d`, `meshy/v7.1/multi-image-to-3d` (built-in rigging + animation) |
| `meshy-7-5` | `meshy/v7.5/text-to-3d`, `meshy/v7.5/image-to-3d`, `meshy/v7.5/multi-image-to-3d` |
| `meshy-rigging` | `meshy/rigging`, `meshy/rigging/multi-animation`, with skeleton templates and the full animation library (IDs 0–696) |
| `meshy-retexture` | `meshy/v7/retexture` |
| `meshy-relief` | `meshy/relief` |

## Use it in an Aethernum team

1. **Team page → AI teams → Role Library → Plugins → Sources:** add `Devoreum/aethernum-fal-plugin`, then add **fal-media** to the Library.
2. **Team page → Setup → Team variables:** add `FAL_KEY` (Team provides) with the team's key from https://fal.ai/dashboard/keys.
3. **Team page → Setup → Add from the Role Library:** pick **fal-media**.

Every member workspace gets the plugin and the key. The skills work in Claude chats and Claude CLI windows.

Elsewhere (plain Claude Code):

```bash
claude plugin marketplace add Devoreum/aethernum-fal-plugin
claude plugin install fal-media@devoreum-fal
export FAL_KEY=...
```

## The script

`plugins/fal-media/scripts/fal.mjs` needs Node 18+ and nothing else. It sends requests the same way fal's official client (`@fal-ai/client`) does:

```bash
node fal.mjs run    <endpoint> --input '<json>' [--out <dir>]   # submit, wait, download every file
node fal.mjs submit <endpoint> --input '<json>'                 # long 3D jobs: start…
node fal.mjs result <endpoint> <request_id> [--out <dir>]       # …and collect later
node fal.mjs status | cancel <endpoint> <request_id>
node fal.mjs upload <file>                                      # local file → fal CDN URL
node fal.mjs check  <endpoint> --input '<json>'                 # validate only, nothing sent
node fal.mjs schema <endpoint> | list
```

- The input is checked against the endpoint's schema before anything is spent. Unknown fields, wrong types, bad enum values and missing required fields are refused, with a "did you mean" hint.
- In URL fields (`image_url`, `image_urls`, `model_url`, …) you can give a local file path; the script uploads it to fal's CDN first.
- The key is sent to fal's API only, never to the signed storage URLs, and is never printed.

## Updating from fal

```bash
npm run check   # does anything fal returns now differ from the repo?
npm run build   # re-fetch every schema, price and the animation library, rewrite the skills
npm test        # schemas, examples, refusals, and the whole protocol against a local fake fal
```

The endpoints and the "when to use" lines are in `tools/catalog.mjs`. Everything else is generated, so don't hand-edit `SKILL.md` or `schemas/`. Bump `PLUGIN.version` in the catalog when you publish a change.

## devoreum-gen

**`devoreum-gen@devoreum-fal`** gives Claude the `dgen` command: Veo 3.1 video (incl. start/end frame), Lyria music, and Gemini / Nano Banana images and text. It talks to Devoreum's hosted service at `https://fda61114-c291-419a-93f0-9dd934293707-19321.aethernum.dev` (built into the script), which calls Google Vertex AI on the owner's Google Cloud free-trial credit. The service enforces its own caps ($280 total, $40/day) and rate limits, shared by everyone who uses it.

You need the service's **access key** from its owner. The key is never stored in this repo.

In an Aethernum team: add this marketplace as a source, add **devoreum-gen** to the Library, add the team variable `DGEN_KEY` (Team provides), then add the plugin to the team's setup.

Elsewhere (plain Claude Code):

```bash
claude plugin marketplace add Devoreum/aethernum-fal-plugin
claude plugin install devoreum-gen@devoreum-fal
export DGEN_KEY=...            # from the service owner
# optional: export DGEN_URL=...  to use another deployment
node plugins/devoreum-gen/scripts/dgen.mjs status   # free: spend, caps, models
```

The script needs Node 18+ and nothing else. See `plugins/devoreum-gen/skills/devoreum-gen/SKILL.md` for the commands, prices and exit codes.
