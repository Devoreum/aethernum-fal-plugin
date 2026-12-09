---
name: nano-banana-lite
description: "Generate or edit images with Nano Banana Lite (Gemini 3.1 Flash Lite Image, \"Nano Banana Flash Lite\") on fal.ai (google/nano-banana-lite, google/nano-banana-lite/edit). Use when the user asks for Nano Banana Lite / Flash Lite, or wants fast, cheap images or quick edits. Holds the full input/output schema of both endpoints."
---

# Nano Banana Lite (Gemini 3.1 Flash Lite Image) — fast image generation and editing

Generated from fal's own API (`tools/build-skills.mjs`) — field lists and `schemas/*.json` are fal's schemas as fal publishes them.

## When to use which endpoint

- Text to image: `google/nano-banana-lite`.
- Edit or combine existing images (pass them in `image_urls`): `google/nano-banana-lite/edit`.

## How to run

Every call goes through the plugin's script. It needs `FAL_KEY` in the environment (a team variable in Aethernum: Team page → Setup → Team variables) and checks your input against the endpoint's schema before it spends anything.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" run <endpoint-id> --input '<json>' [--out <dir>]      # submit, wait, print the result JSON
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" submit <endpoint-id> --input '<json>'                  # start a long job, print its request_id
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" status <endpoint-id> <request_id>                      # IN_QUEUE / IN_PROGRESS / COMPLETED
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" result <endpoint-id> <request_id> [--out <dir>]        # wait for it and print the result
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" upload <local-file>                                   # put a local file on fal's CDN, print its URL
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" schema <endpoint-id>                                   # print the input/output schema
```

- `--input` also takes `@file.json`.
- Any input field that takes a URL (`image_url`, `image_urls`, `model_url`, `video_url`, …) may be given a local file path instead; the script uploads it to fal first.
- `--out <dir>` downloads every file in the result (images, GLB/FBX/OBJ/USDZ, textures, animations) into that folder and prints the local paths too.
- Never print or echo `FAL_KEY`.

## File objects

Fields typed `object (File)`, `object (Image)` and so on below are fal file objects with these fields (download from `url`):

### `ImageFile`

| Field | Type | Description |
|---|---|---|
| `url` | string | The URL where the file can be downloaded from. |
| `content_type` | string \| null | The mime type of the file. Example: `"image/png"` |
| `file_name` | string \| null | The name of the file. It will be auto-generated if not provided. Example: `"z9RV14K95DvU.png"` |
| `file_size` | integer \| null | The size of the file in bytes. Example: `4404019` |
| `width` | integer \| null | The width of the image |
| `height` | integer \| null | The height of the image |

## `google/nano-banana-lite`

**Nano Banana Lite** · text-to-image — Nano banana lite is the efficiency-focused model in the image generation family. Sub-2 second latency with cost-effective generation and editing, fast multi-turn local edits, and 14 supported aspect ratios.

**Price** (fal's model page): Text tokens (per 1M): **$0.3125** input, **$1.875** output. Image tokens (per 1M): **$0.3125** input, **$37.50** output. Output images are generated at a fixed 1K (1024x1024px)

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" run google/nano-banana-lite --input '{"prompt":"A minimalist logo of a paper plane"}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `prompt` | string | **yes** |  | The text prompt to generate an image from. (min length 3, max length 50000) Example: `"An action shot of a black lab swimming in an inground suburban swimming pool. The camera is placed meticulously on the water line, dividing the image in half, revealing both the dogs head above water holding a tennis ball in it's mouth, and it's paws paddling underwater."` |
| `system_prompt` | string |  | "" | Optional system instruction that steers the model's persona and output style across the request. Leave blank to omit; when provided, it is sent as the system instruction to Gemini (or as a system message on OpenAI-compatible providers). (max length 50000) |
| `aspect_ratio` | "auto" \| "21:9" \| "16:9" \| "3:2" \| "4:3" \| "5:4" \| "1:1" \| "4:5" \| "3:4" \| "2:3" \| "9:16" \| "4:1" \| "1:4" \| "8:1" \| "1:8" \| null |  | "auto" | The aspect ratio of the generated image. Supports extreme ratios: 4:1, 1:4, 8:1, 1:8. Use "auto" to let the model decide based on the prompt. |
| `num_images` | integer |  | 1 | The number of images to generate. (min 1, max 4) |
| `seed` | integer \| null |  |  | The seed for the random number generator. |
| `output_format` | "jpeg" \| "png" \| "webp" |  | "png" | The format of the generated image. |
| `safety_tolerance` | "1" \| "2" \| "3" \| "4" \| "5" \| "6" |  | "4" | The safety tolerance level for content moderation. 1 is the most strict (blocks most content), 6 is the least strict. |
| `sync_mode` | boolean |  | false | If `True`, the media will be returned as a data URI and the output data won't be available in the request history. |
| `limit_generations` | boolean |  | true | Experimental parameter to limit the number of generations from each round of prompting to 1. Set to `True` to to disregard any instructions in the prompt regarding the number of images to generate and ignore any intermediate images generated by the model. This may affect generation quality. |
| `thinking_level` | "minimal" \| "high" \| null |  |  | When set, enables model thinking with the given level ('minimal' or 'high') and includes thoughts in the generation. Omit to disable. |

### Output

| Field | Type | Description |
|---|---|---|
| `images` | object (ImageFile)[] | The generated images. Example: `[{"content_type":"image/png","file_name":"nano-banana-lite-t2i-output.png","url":"https://storage.googleapis.com/falserverless/example_outputs/nano-banana-2-t2i-output.png"}]` |
| `description` | string | The description of the generated images. |

Full JSON Schema: `schemas/google__nano-banana-lite.json` (input and output, exactly as fal publishes them).

## `google/nano-banana-lite/edit`

**Nano Banana Lite Edit** · image-to-image — Nano banana lite is the efficiency-focused model in the image generation family. Sub-2 second latency with cost-effective generation and editing, fast multi-turn local edits, and 14 supported aspect ratios.

**Price** (fal's model page): Text tokens (per 1M): **$0.3125** input, **$1.875** output. Image tokens (per 1M): **$0.3125** input, **$37.50** output. Output images are generated at a fixed 1K (1024x1024px)

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" run google/nano-banana-lite/edit --input '{"prompt":"Remove the background people","image_urls":["https://example.com/photo.png"]}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `prompt` | string | **yes** |  | The prompt for image editing. (min length 3, max length 50000) Example: `"make a photo of the man driving the car down the california coastline"` |
| `system_prompt` | string |  | "" | Optional system instruction that steers the model's persona and output style across the request. Leave blank to omit; when provided, it is sent as the system instruction to Gemini (or as a system message on OpenAI-compatible providers). (max length 50000) |
| `aspect_ratio` | "auto" \| "21:9" \| "16:9" \| "3:2" \| "4:3" \| "5:4" \| "1:1" \| "4:5" \| "3:4" \| "2:3" \| "9:16" \| "4:1" \| "1:4" \| "8:1" \| "1:8" \| null |  | "auto" | The aspect ratio of the generated image. Supports extreme ratios: 4:1, 1:4, 8:1, 1:8. |
| `image_urls` | string[] |  |  | The URLs of the images to use for image-to-image generation or image editing. Example: `["https://storage.googleapis.com/falserverless/example_inputs/nano-banana-edit-input.png","https://storage.googleapis.com/falserverless/example_inputs/nano-banana-edit-input-2.png"]` |
| `num_images` | integer |  | 1 | The number of images to generate. (min 1, max 4) |
| `seed` | integer \| null |  |  | The seed for the random number generator. |
| `output_format` | "jpeg" \| "png" \| "webp" |  | "png" | The format of the generated image. |
| `safety_tolerance` | "1" \| "2" \| "3" \| "4" \| "5" \| "6" |  | "4" | The safety tolerance level for content moderation. 1 is the most strict (blocks most content), 6 is the least strict. |
| `sync_mode` | boolean |  | false | If `True`, the media will be returned as a data URI and the output data won't be available in the request history. |
| `limit_generations` | boolean |  | true | Experimental parameter to limit the number of generations from each round of prompting to 1. Set to `True` to to disregard any instructions in the prompt regarding the number of images to generate and ignore any intermediate images generated by the model. This may affect generation quality. |
| `thinking_level` | "minimal" \| "high" \| null |  |  | When set, enables model thinking with the given level ('minimal' or 'high') and includes thoughts in the generation. Omit to disable. |

### Output

| Field | Type | Description |
|---|---|---|
| `images` | object (ImageFile)[] | The edited images. Example: `[{"content_type":"image/png","file_name":"nano-banana-lite-edit-output.png","url":"https://storage.googleapis.com/falserverless/example_outputs/nano-banana-2-edit-output.png"}]` |
| `description` | string | The description of the generated images. |

Full JSON Schema: `schemas/google__nano-banana-lite__edit.json` (input and output, exactly as fal publishes them).

