---
name: nano-banana-3
description: "Generate or edit images with Google's Nano Banana 3 on fal.ai (google/nano-banana-3, google/nano-banana-3/edit). Use when the user asks for Nano Banana 3, for the highest-quality image generation or editing, exact hex colours or named fonts, text that must read correctly or be translated, transparent backgrounds, masked edits of one object, consistent characters or products from several reference images, or output up to 8K. Holds the full input/output schema of both endpoints, what each call costs, and how to use each feature."
---

# Nano Banana 3 (Google) — image generation and editing

Generated from fal's own API (`tools/build-skills.mjs`) — field lists and `schemas/*.json` are fal's schemas as fal publishes them.

## When to use which endpoint

- Text to image: `google/nano-banana-3`.
- Edit or combine existing images (pass them in `image_urls`): `google/nano-banana-3/edit`.
- Upscaling, SVG layers, segmentation, layer decomposition, dense perception and frames from video are in the `nano-banana-3-tools` skill.
- Game sprites (animated sprite sheets, sprite stacking): the `game-sprites` skill has the tested workflow.

## What a call costs

fal bills Nano Banana 3 by tokens (fal's exact rates are under each endpoint below). The output image is most of the cost, and it depends on `resolution`:

| `resolution` | Output image tokens | About, per image on fal |
|---|---|---|
| 1K | 1,120 | $0.040 |
| 2K | 1,680 | $0.059 |
| 4K | 3,780 | $0.133 |
| 8K | 11,340 | $0.400 |

Tokens per tier are Google's (Nano Banana 3 model spec); the price is fal's output image rate, $35.294 per 1M tokens.

- Every returned image is billed: `num_images: 4` at 2K costs four times the 2K price.
- On top of that come input tokens (about 1,120 per input image and per PDF page) and thinking tokens at the text output rate. `thinking_level: "high"` thinks the most, `minimal` the least.
- Before a paid call, tell the user the endpoint, the resolution, how many images, and this estimate.

## Using the Nano Banana 3 features

- **Exact colours:** write the hex code in the prompt next to a colour name, e.g. `cobalt-blue (#1B4F9C) jacket trim`. There is no colour field.
- **Fonts:** name the font and weight in the prompt, e.g. `headline in bold Nunito sans-serif`. Put the exact words in quotes: `title 'PARIS JAZZ 2026'`.
- **Dense text** (posters, menus, infographics): `resolution: "2K"` and `thinking_level: "high"`.
- **Translate the text in an image:** `/edit` with the image and e.g. `Translate all text into Japanese, keep the fonts, colours and layout`.
- **Change one object, keep the rest:** name the object in the prompt (`Replace the blue mug with a glass of iced tea, change nothing else`). For an exact area, add `mask_url`: a lossless PNG the same size as `image_urls[0]`, white where the edit may happen, black where the image must stay.
- **Transparent stickers, icons and logos:** `background: "transparent"` with `output_format: "png"`. Don't describe a checkerboard or a white or black background in the prompt.
- **Same character, product or brand across images:** pass the references in `image_urls` (up to 14) and say which image is which: `the woman from image 1 wearing the jacket from image 2`. Virtual try-on works the same way.
- **Several edits in a row:** fal keeps no session. Send the previous result's URL as `image_urls` of the next `/edit` call, and repeat what must stay (`keep the transparent background`).
- **Current, real-world subjects** (recent events, real places and products): `enable_web_search` and/or `enable_image_search`.
- **A video or PDF as context:** `/edit` takes `video_url` (a file up to 15 MB, or a YouTube URL) or `pdf_url` (up to 15 MB); `image_urls` is then optional.
- **Layers, editable SVG, cutouts, upscaling, depth and normal maps:** the `nano-banana-3-tools` skill.

## Good to know

- `aspect_ratio: "auto"`: from text, the model picks a ratio from the prompt (Google's fallback is 16:9); an edit keeps the input's ratio. Set it when you need a fixed frame.
- `thinking_level`: `minimal` for quick drafts and simple edits, `medium` (default) for most work, `high` for dense text and layouts with many objects.
- 4K and 8K at `high` can take several minutes: use `submit` + `result`. An 8K PNG is about 100 MB; `jpeg` is about half and returns sooner.
- `seed`: Google lists seed as unsupported by this model, so a seed won't reproduce an image.
- Every image carries an invisible SynthID watermark and C2PA Content Credentials.

## Not available through fal

Google's own API has these; fal's endpoints don't take them: custom pixel sizes (`WIDTHxHEIGHT`, about 512×512 to 2048×2048), stateful multi-turn sessions, batch pricing (half price), JPEG quality, person-generation settings, thought summaries, and more than one video per request.

Sources: Google's [Nano Banana 3 model spec](https://docs.cloud.google.com/gemini/platform/models/gemini/nano-banana-3), [developer guide](https://docs.cloud.google.com/gemini/platform/models/guides/gemini-nano-banana-3) and [launch post](https://blog.google/innovation-and-ai/models-and-research/gemini-models/nano-banana-3/) (8 December 2026).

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

## `google/nano-banana-3`

**Nano Banana 3** · text-to-image — Nano Banana 3 by Google generates images from text prompts, with editable SVG layers, transparent backgrounds, color and font control, and output up to 8K.

**Price** (fal's model page): Billing is based on token usage at $1 per unit. Input text and image tokens cost $1.764 per million tokens; output text and reasoning tokens cost $8.823 per million tokens; output image tokens cost $35.294 per million tokens. Total cost varies with the input, resolution, reasoning, and generated cutouts.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" run google/nano-banana-3 --input '{"prompt":"A red fox in a snowy forest at dawn, photorealistic"}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `prompt` | string | **yes** |  | The text prompt to generate an image from. (min length 3, max length 50000) Example: `"An action shot of a black lab swimming in an inground suburban swimming pool. The camera is placed meticulously on the water line, dividing the image in half, revealing both the dogs head above water holding a tennis ball in it's mouth, and it's paws paddling underwater."` |
| `num_images` | integer |  | 1 | The number of images to generate. (min 1, max 4) |
| `seed` | integer \| null |  |  | The seed for the random number generator. |
| `aspect_ratio` | "auto" \| "21:9" \| "16:9" \| "3:2" \| "4:3" \| "5:4" \| "1:1" \| "4:5" \| "3:4" \| "2:3" \| "9:16" \| "4:1" \| "1:4" \| "8:1" \| "1:8" \| null |  | "auto" | The aspect ratio of the generated image. Supports extreme ratios: 4:1, 1:4, 8:1, 1:8. Use "auto" to let the model decide based on the prompt. |
| `output_format` | "jpeg" \| "png" \| "webp" |  | "png" | The format of the generated image. |
| `safety_tolerance` | "1" \| "2" \| "3" \| "4" \| "5" \| "6" |  | "4" | The safety tolerance level for content moderation. 1 is the most strict (blocks most content), 6 is the least strict. |
| `sync_mode` | boolean |  | false | If `True`, the media will be returned as a data URI and the output data won't be available in the request history. |
| `system_prompt` | string |  | "" | Optional system instruction that steers the model's persona and output style across the request. Leave blank to omit; when provided, it is sent as the system instruction to Gemini. (max length 50000) |
| `resolution` | "1K" \| "2K" \| "4K" \| "8K" |  | "1K" | The resolution of the image to generate. Tiers are by pixel area, so 8K at 16:9 is 10880x6120. An 8K image in the default `png` output format is about 100 MB; `jpeg` is roughly half that and returns sooner. Google notes that 4K and 8K at the `high` thinking level can take several minutes. |
| `background` | "auto" \| "transparent" \| "opaque" |  | "auto" | Background transparency mode (`auto`, `transparent`, or `opaque`). `transparent` requires `output_format='png'` and produces a true RGBA PNG. |
| `limit_generations` | boolean |  | true | Experimental parameter to limit the number of generations from each round of prompting to 1. Set to `True` to to disregard any instructions in the prompt regarding the number of images to generate and ignore any intermediate images generated by the model. This may affect generation quality. |
| `enable_web_search` | boolean |  | false | Enable web search for the image generation task. This will allow the model to use the latest information from the web to generate the image. |
| `enable_image_search` | boolean |  | false | Enable Google Image Search grounding alongside or instead of web search. |
| `thinking_level` | "minimal" \| "medium" \| "high" \| null |  | "medium" | How much the model reasons before generating. Higher levels can improve complex compositions and use more thinking tokens. |

### Output

| Field | Type | Description |
|---|---|---|
| `images` | object (ImageFile)[] | The generated images. Example: `[{"content_type":"image/png","file_name":"nano-banana-2-t2i-output.png","url":"https://storage.googleapis.com/falserverless/example_outputs/nano-banana-2-t2i-output.png"}]` |
| `description` | string | The description of the generated images. |

Full JSON Schema: `schemas/google__nano-banana-3.json` (input and output, exactly as fal publishes them).

## `google/nano-banana-3/edit`

**Nano Banana 3 Edit** · image-to-image — Nano Banana 3 Edit by Google edits reference images with text instructions, keeping multi-turn edits consistent, with editable SVG layers, transparent backgrounds, adaptive scene effects and output up to 8K.

**Price** (fal's model page): Text/thinking tokens (per 1M): **$1.764** input, **$8.823** output. Image tokens (per 1M): **$1.764** input, **$35.294** output. Changing the **resolution** parameter significantly affects cost; by default we use **1K**.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" run google/nano-banana-3/edit --input '{"prompt":"Make the sky a sunset","image_urls":["https://example.com/photo.png"]}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `prompt` | string | **yes** |  | The prompt for image editing. (min length 3, max length 50000) Example: `"make a photo of the man driving the car down the california coastline"` |
| `num_images` | integer |  | 1 | The number of images to generate. (min 1, max 4) |
| `seed` | integer \| null |  |  | The seed for the random number generator. |
| `aspect_ratio` | "auto" \| "21:9" \| "16:9" \| "3:2" \| "4:3" \| "5:4" \| "1:1" \| "4:5" \| "3:4" \| "2:3" \| "9:16" \| "4:1" \| "1:4" \| "8:1" \| "1:8" \| null |  | "auto" | The aspect ratio of the generated image. Supports extreme ratios: 4:1, 1:4, 8:1, 1:8. |
| `output_format` | "jpeg" \| "png" \| "webp" |  | "png" | The format of the generated image. |
| `safety_tolerance` | "1" \| "2" \| "3" \| "4" \| "5" \| "6" |  | "4" | The safety tolerance level for content moderation. 1 is the most strict (blocks most content), 6 is the least strict. |
| `sync_mode` | boolean |  | false | If `True`, the media will be returned as a data URI and the output data won't be available in the request history. |
| `image_urls` | string[] |  |  | The URLs of the images to use for image-to-image generation or image editing. Optional when `video_url` or `pdf_url` is provided. When `mask_url` is provided, `image_urls[0]` is used as the `BASE_IMAGE`. Example: `["https://storage.googleapis.com/falserverless/example_inputs/nano-banana-edit-input.png","https://storage.googleapis.com/falserverless/example_inputs/nano-banana-edit-input-2.png"]` |
| `system_prompt` | string |  | "" | Optional system instruction that steers the model's persona and output style across the request. Leave blank to omit; when provided, it is sent as the system instruction to Gemini. (max length 50000) |
| `resolution` | "1K" \| "2K" \| "4K" \| "8K" |  | "1K" | The resolution of the image to generate. Tiers are by pixel area, so 8K at 16:9 is 10880x6120. An 8K image in the default `png` output format is about 100 MB; `jpeg` is roughly half that and returns sooner. Google notes that 4K and 8K at the `high` thinking level can take several minutes. |
| `mask_url` | string \| null |  |  | Optional lossless binary PNG mask matching the EXIF-oriented dimensions of `image_urls[0]`. White pixels (>127) are editable; black pixels (<=127) remain preserved. |
| `video_url` | string \| null |  |  | Optional video to use as input context. Accepts an http(s)/data URL to a video file (downloaded and sent inline, max 15MB) or a YouTube URL (passed through to the model without downloading). |
| `pdf_url` | string \| null |  |  | Optional PDF document to use as input context. Accepts an http(s)/data URL (downloaded and sent inline, max 15MB). |
| `limit_generations` | boolean |  | true | Experimental parameter to limit the number of generations from each round of prompting to 1. Set to `True` to to disregard any instructions in the prompt regarding the number of images to generate and ignore any intermediate images generated by the model. This may affect generation quality. |
| `enable_web_search` | boolean |  | false | Enable web search for the image generation task. This will allow the model to use the latest information from the web to generate the image. |
| `enable_image_search` | boolean |  | false | Enable Google Image Search grounding alongside or instead of web search. |
| `background` | "auto" \| "transparent" \| "opaque" |  | "auto" | Background transparency mode (`auto`, `transparent`, or `opaque`). `transparent` requires `output_format='png'` and produces a true RGBA PNG. |
| `thinking_level` | "minimal" \| "medium" \| "high" \| null |  | "medium" | How much the model reasons before generating. Higher levels can improve complex compositions and use more thinking tokens. |

### Output

| Field | Type | Description |
|---|---|---|
| `images` | object (ImageFile)[] | The edited images. Example: `[{"content_type":"image/png","file_name":"nano-banana-multi-edit-output.png","url":"https://storage.googleapis.com/falserverless/example_outputs/nano-banana-multi-edit-output.png"}]` |
| `description` | string | The description of the generated images. |

Full JSON Schema: `schemas/google__nano-banana-3__edit.json` (input and output, exactly as fal publishes them).

