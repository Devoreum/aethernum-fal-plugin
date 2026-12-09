---
name: nano-banana-3-tools
description: "Nano Banana 3 image tools on fal.ai: upsample (upscale), svg-layering (layered editable SVG), segment (object cutouts as transparent PNGs), layer-decomposition, dense-perception and video-to-image. Use when the user wants to upscale an image, get an editable/layered SVG, cut objects out, split an image into layers, run dense perception, or make an image from a video. Holds the full input/output schema of every endpoint, what each call costs, and tips per tool."
---

# Nano Banana 3 tools — upsample, SVG layering, segment, layer decomposition, dense perception, video to image

Generated from fal's own API (`tools/build-skills.mjs`) — field lists and `schemas/*.json` are fal's schemas as fal publishes them.

## When to use which endpoint

- Upscale: `google/nano-banana-3/upsample`.
- Layered, editable SVG with live text: `google/nano-banana-3/svg-layering`.
- Cut objects out as transparent PNGs: `google/nano-banana-3/segment`.
- Split an image into layers: `google/nano-banana-3/layer-decomposition` (for cutout characters and parallax backgrounds see the `game-sprites` skill).
- Dense perception tasks on an image: `google/nano-banana-3/dense-perception` (`task` is required).
- An image from a video (or YouTube URL): `google/nano-banana-3/video-to-image`.

## What a call costs

fal bills these tools by tokens (fal's exact rates are under each endpoint below). The output images are most of the cost, and each one depends on `resolution`:

| `resolution` | Output image tokens | About, per image on fal |
|---|---|---|
| 1K | 1,120 | $0.040 |
| 2K | 1,680 | $0.059 |
| 4K | 3,780 | $0.133 |
| 8K | 11,340 | $0.400 |

Tokens per tier are Google's (Nano Banana 3 model spec); the price is fal's output image rate, $35.294 per 1M tokens.

- Every returned image is billed: each `segment` cutout, each `layer-decomposition` layer (4 layers at 2K cost four times the 2K price), each `upsample` output.
- `upsample`, `segment`, `layer-decomposition` and `dense-perception` default to `2K`; `svg-layering` and `video-to-image` default to `1K`.
- `upsample` does no thinking, so you pay for the input and the output image only. The others also bill thinking tokens at the text output rate.
- Before a paid call, tell the user the endpoint, the resolution, how many images or layers, and this estimate.

## Tips per tool

- **`upsample`:** images only, no prompt; composition and aspect ratio are kept. 8K needs an input of at least 2K, so a 1K image goes 1K → 2K → 8K in two calls.
- **`svg-layering`:** put the exact text in quotes (`clean title 'PARIS JAZZ 2026'`); it comes back as live `<text>` in the SVG. Google caps the raster images embedded in the SVG at 2K. Look at `preview_image` to check the result.
- **`segment`:** list what to cut out in `objects` (up to 10). In a crowded scene, also send `marked_image_url`: a copy of the image with a bold red box, circle or arrow on the target, while `image_url` stays clean. `placement: "original"` keeps canvas coordinates for putting the cutout back; `centered` gives a ready-made sticker. Use `thinking_level: "high"` for several objects.
- **`layer-decomposition`:** set `aspect_ratio` to the source image's. Describe the layers in `layers`: first the background with everything removed and filled in, then each part back to front, asking for what was hidden behind nearer layers to be painted in. **fal returns them in a different order than its output description says:** in tests (December 2026) the parts came first in your order and the background came **last**, so check which layer is opaque before stacking. The layers line up on one canvas; to change one, edit it with `google/nano-banana-3/edit` and stack them back. The `game-sprites` skill uses this for cutout characters and parallax backgrounds.
- **`dense-perception`:** returns a picture of the result, not raw numbers: flat-colour masks for `instance_segmentation` (set `target`), a rainbow depth gradient for `metric_depth`, an RGB normal map for `surface_normals`. Use `prompt` for edge cases, e.g. treat glass as opaque.
- **`video-to-image`:** a video file up to 15 MB or a YouTube URL in `video_url`; add `image_urls` (up to 14) as references, e.g. a logo to put on the poster.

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

### `File`

| Field | Type | Description |
|---|---|---|
| `url` | string | The URL where the file can be downloaded from. |
| `content_type` | string \| null | The mime type of the file. Example: `"image/png"` |
| `file_name` | string \| null | The name of the file. It will be auto-generated if not provided. Example: `"z9RV14K95DvU.png"` |
| `file_size` | integer \| null | The size of the file in bytes. Example: `4404019` |

## `google/nano-banana-3/upsample`

**Nano Banana 3 Upsample** · image-to-image — Nano Banana 3 Upsample by Google upscales images to higher resolutions while enhancing fine details, textures, and visual clarity.

**Price** (fal's model page): Text/thinking tokens (per 1M): **$1.764** input, **$8.823** output. Image tokens (per 1M): **$1.764** input, **$35.294** output. Changing the **resolution** parameter significantly affects cost; by default we use **1K**.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" run google/nano-banana-3/upsample --input '{"image_urls":["https://example.com/photo.png"]}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `image_urls` | string[] | **yes** |  | 1 to 14 input images to upscale while preserving composition and aspect ratio. (min items 1, max items 14) |
| `resolution` | "2K" \| "4K" \| "8K" |  | "2K" | Target upscale resolution tier (`2K`, `4K`, or `8K`). `8K` requires at least a `2K`-tier input image. |
| `output_format` | "jpeg" \| "png" \| "webp" |  | "png" | The format of the upscaled output images. |
| `sync_mode` | boolean |  | false | If `True`, return data URIs directly instead of uploading to CDN. |
| `safety_tolerance` | "1" \| "2" \| "3" \| "4" \| "5" \| "6" |  | "4" | The safety tolerance level for the upsampling request. |

### Output

| Field | Type | Description |
|---|---|---|
| `images` | object (ImageFile)[] | The upscaled images, one per input image in input order. |

Full JSON Schema: `schemas/google__nano-banana-3__upsample.json` (input and output, exactly as fal publishes them).

## `google/nano-banana-3/svg-layering`

**Nano Banana 3 SVG Layering** · image-to-image — Nano Banana 3 SVG Layering by Google generates layered SVG graphics with editable text and independently editable visual elements.

**Price** (fal's model page): Text/thinking tokens (per 1M): **$1.764** input, **$8.823** output. Image tokens (per 1M): **$1.764** input, **$35.294** output. Changing the **resolution** parameter significantly affects cost; by default we use **1K**.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" run google/nano-banana-3/svg-layering --input '{"prompt":"A flat poster for a coffee shop called Ember"}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `prompt` | string | **yes** |  | The text prompt describing the layered SVG graphic to generate. (min length 3, max length 50000) Example: `"A minimalist mid-century modern poster for a jazz festival in Paris, bold geometric saxophone silhouette, warm terracotta, navy, and cream palette, clean title 'PARIS JAZZ 2026'."` |
| `system_prompt` | string |  | "" | Optional system instruction that steers the model's persona and output style. (max length 50000) |
| `image_urls` | string[] |  |  | Optional reference image URLs (up to 14) to guide SVG generation. (max items 14) |
| `aspect_ratio` | "auto" \| "21:9" \| "16:9" \| "3:2" \| "4:3" \| "5:4" \| "1:1" \| "4:5" \| "3:4" \| "2:3" \| "9:16" \| "4:1" \| "1:4" \| "8:1" \| "1:8" \| null |  | "auto" | The aspect ratio of the generated layered SVG and preview. |
| `resolution` | "1K" \| "2K" \| "4K" \| "8K" |  | "1K" | The resolution of the image to generate. Tiers are by pixel area, so 8K at 16:9 is 10880x6120. An 8K image in the default `png` output format is about 100 MB; `jpeg` is roughly half that and returns sooner. Google notes that 4K and 8K at the `high` thinking level can take several minutes. |
| `thinking_level` | "minimal" \| "medium" \| "high" \| null |  | "medium" | How much the model reasons before generating the layered SVG. |
| `seed` | integer \| null |  |  | Optional random seed for reproducibility. |
| `sync_mode` | boolean |  | false | If `True`, return data URIs directly instead of uploading to CDN. |
| `safety_tolerance` | "1" \| "2" \| "3" \| "4" \| "5" \| "6" |  | "4" | The safety tolerance level for the generation. |

### Output

| Field | Type | Description |
|---|---|---|
| `svg` | object (File) | Self-contained, editable layered SVG (`image/svg+xml`). |
| `preview_image` | object (ImageFile) \| null | Flattened raster PNG preview returned alongside the layered SVG. |
| `description` | string | Optional text description returned by the model. |

Full JSON Schema: `schemas/google__nano-banana-3__svg-layering.json` (input and output, exactly as fal publishes them).

## `google/nano-banana-3/segment`

**Nano Banana 3** · image-to-image — Nano Banana 3 by Google extracts objects from images as transparent PNG cutouts, using text descriptions or visual markup to select subjects and control their placement.

**Price** (fal's model page): Text/thinking tokens (per 1M): **$1.764** input, **$8.823** output. Image tokens (per 1M): **$1.764** input, **$35.294** output. Changing the **resolution** parameter significantly affects cost; by default we use **1K**.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" run google/nano-banana-3/segment --input '{"image_url":"https://example.com/photo.png"}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `image_url` | string | **yes** |  | Clean input image URL to segment objects from. |
| `objects` | string[] |  |  | One or more target object descriptions to extract onto transparent RGBA PNGs (in order). (max items 10) |
| `marked_image_url` | string \| null |  |  | Optional copy of `image_url` with bold visual markup (e.g. red box, circle, or arrow) around the target object to disambiguate crowded scenes. |
| `prompt` | string |  | "" | Optional custom segmentation instructions. Required if both `objects` and `marked_image_url` are omitted. (max length 50000) |
| `placement` | "original" \| "centered" |  | "original" | Placement of the extracted cutout: `original` preserves canvas coordinates for recompositing; `centered` centers the cutout with even transparent margins. |
| `aspect_ratio` | "auto" \| "21:9" \| "16:9" \| "3:2" \| "4:3" \| "5:4" \| "1:1" \| "4:5" \| "3:4" \| "2:3" \| "9:16" \| "4:1" \| "1:4" \| "8:1" \| "1:8" \| null |  | "auto" | Output aspect ratio. |
| `resolution` | "1K" \| "2K" \| "4K" \| "8K" |  | "2K" | The resolution of the image to generate. Tiers are by pixel area, so 8K at 16:9 is 10880x6120. An 8K image in the default `png` output format is about 100 MB; `jpeg` is roughly half that and returns sooner. Google notes that 4K and 8K at the `high` thinking level can take several minutes. |
| `thinking_level` | "minimal" \| "medium" \| "high" \| null |  | "medium" | Reasoning depth. Use `high` when extracting multiple objects in one call. |
| `seed` | integer \| null |  |  | Optional random seed for reproducibility. |
| `sync_mode` | boolean |  | false | If `True`, return data URIs directly instead of uploading to CDN. |
| `safety_tolerance` | "1" \| "2" \| "3" \| "4" \| "5" \| "6" |  | "4" | The safety tolerance level for the request. |

### Output

| Field | Type | Description |
|---|---|---|
| `images` | object (ImageFile)[] | The edited images. Example: `[{"content_type":"image/png","file_name":"nano-banana-multi-edit-output.png","url":"https://storage.googleapis.com/falserverless/example_outputs/nano-banana-multi-edit-output.png"}]` |
| `description` | string | The description of the generated images. |

Full JSON Schema: `schemas/google__nano-banana-3__segment.json` (input and output, exactly as fal publishes them).

## `google/nano-banana-3/layer-decomposition`

**Nano Banana 3** · image-to-image — Nano Banana 3 by Google decomposes an image into 3 to 6 aligned PNG layers, with an inpainted background and transparent foreground objects for compositing.

**Price** (fal's model page): Text/thinking tokens (per 1M): **$1.764** input, **$8.823** output. Image tokens (per 1M): **$1.764** input, **$35.294** output. Changing the **resolution** parameter significantly affects cost; by default we use **1K**.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" run google/nano-banana-3/layer-decomposition --input '{"image_url":"https://example.com/photo.png"}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `image_url` | string | **yes** |  | Input image URL to decompose into 3 to 6 full-canvas registered PNG layers. |
| `layers` | string[] \| null |  |  | Optional ordered layer descriptions (3 to 6 items), starting with Layer 0 (the clean inpainted background) followed by each transparent foreground layer. Overrides `num_layers` when provided. (min items 3, max items 6) |
| `num_layers` | integer |  | 4 | Number of layers to decompose the image into (3 to 6) when `layers` descriptions are not explicitly specified. (min 3, max 6) |
| `prompt` | string |  | "" | Optional extra decomposition instructions (e.g. omitting text from foreground layers). (max length 50000) |
| `aspect_ratio` | "auto" \| "21:9" \| "16:9" \| "3:2" \| "4:3" \| "5:4" \| "1:1" \| "4:5" \| "3:4" \| "2:3" \| "9:16" \| "4:1" \| "1:4" \| "8:1" \| "1:8" \| null |  | "auto" | Output aspect ratio. Match the source image's aspect ratio to prevent spatial drift. |
| `resolution` | "1K" \| "2K" \| "4K" \| "8K" |  | "2K" | The resolution of the image to generate. Tiers are by pixel area, so 8K at 16:9 is 10880x6120. An 8K image in the default `png` output format is about 100 MB; `jpeg` is roughly half that and returns sooner. Google notes that 4K and 8K at the `high` thinking level can take several minutes. |
| `thinking_level` | "minimal" \| "medium" \| "high" \| null |  | "high" | Reasoning depth. `high` is recommended for tight spatial registration across layers. |
| `seed` | integer \| null |  |  | Optional random seed for reproducibility. |
| `sync_mode` | boolean |  | false | If `True`, return data URIs directly instead of uploading to CDN. |
| `safety_tolerance` | "1" \| "2" \| "3" \| "4" \| "5" \| "6" |  | "4" | The safety tolerance level for the request. |

### Output

| Field | Type | Description |
|---|---|---|
| `layers` | object (ImageFile)[] | Full-canvas registered PNG layers in z-order (index 0 = inpainted background; 1..N = transparent RGBA foreground layers). |
| `description` | string | Optional text description returned by the model. |

Full JSON Schema: `schemas/google__nano-banana-3__layer-decomposition.json` (input and output, exactly as fal publishes them).

## `google/nano-banana-3/dense-perception`

**Nano Banana 3** · image-to-image — Nano Banana 3 by Google turns images into pixel-aligned PNG maps for instance segmentation, metric depth estimation, and surface normals, guided by text instructions.

**Price** (fal's model page): Text/thinking tokens (per 1M): **$1.764** input, **$8.823** output. Image tokens (per 1M): **$1.764** input, **$35.294** output. Changing the **resolution** parameter significantly affects cost; by default we use **1K**.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" run google/nano-banana-3/dense-perception --input '{"image_url":"https://example.com/street.png","task":"metric_depth"}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `image_url` | string | **yes** |  | Input image URL to analyze into a pixel-aligned lossless PNG perception map. |
| `task` | "instance_segmentation" \| "metric_depth" \| "surface_normals" | **yes** |  | Dense visual perception task: `instance_segmentation` (flat-color masks), `metric_depth` (rainbow gradient 0m->inf), or `surface_normals` (camera-space RGB normal map). |
| `target` | string |  | "" | Target object category for `instance_segmentation` (e.g. `corn kernel`, `car`, `person`). (max length 5000) |
| `prompt` | string |  | "" | Optional natural-language steering instruction (e.g. treating glass as opaque vs transparent for `metric_depth`, or ignoring paper creases for `surface_normals`). (max length 50000) |
| `aspect_ratio` | "auto" \| "21:9" \| "16:9" \| "3:2" \| "4:3" \| "5:4" \| "1:1" \| "4:5" \| "3:4" \| "2:3" \| "9:16" \| "4:1" \| "1:4" \| "8:1" \| "1:8" \| null |  | "auto" | Output aspect ratio. |
| `resolution` | "1K" \| "2K" \| "4K" \| "8K" |  | "2K" | The resolution of the image to generate. Tiers are by pixel area, so 8K at 16:9 is 10880x6120. An 8K image in the default `png` output format is about 100 MB; `jpeg` is roughly half that and returns sooner. Google notes that 4K and 8K at the `high` thinking level can take several minutes. |
| `thinking_level` | "minimal" \| "medium" \| "high" \| null |  | "high" | Reasoning depth. `high` is recommended for dense visual perception. |
| `seed` | integer \| null |  |  | Optional random seed for reproducibility. |
| `sync_mode` | boolean |  | false | If `True`, return data URIs directly instead of uploading to CDN. |
| `safety_tolerance` | "1" \| "2" \| "3" \| "4" \| "5" \| "6" |  | "4" | The safety tolerance level for the request. |

### Output

| Field | Type | Description |
|---|---|---|
| `image` | object (ImageFile) | Lossless PNG perception map aligned 1:1 with the input image. |
| `task` | "instance_segmentation" \| "metric_depth" \| "surface_normals" | The dense visual perception task that produced this map. |
| `description` | string | Optional text description returned by the model. |

Full JSON Schema: `schemas/google__nano-banana-3__dense-perception.json` (input and output, exactly as fal publishes them).

## `google/nano-banana-3/video-to-image`

**Nano Banana 3 Video to Image** · unknown — Nano Banana 3 Video to Image by Google generates images from video inputs and text instructions, leveraging temporal context and visual understanding, with support for direct video and YouTube URLs.

**Price** (fal's model page): Text/thinking tokens (per 1M): **$1.764** input, **$8.823** output. Image tokens (per 1M): **$1.764** input, **$35.294** output. Changing the **resolution** parameter significantly affects cost; by default we use **1K**.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" run google/nano-banana-3/video-to-image --input '{"prompt":"The best frame of the goal, as a poster","video_url":"https://example.com/clip.mp4"}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `prompt` | string | **yes** |  | The prompt describing the image to generate from the video context. (min length 3, max length 50000) Example: `"Generate a cinematic movie poster that captures the key themes and visual style of this video."` |
| `num_images` | integer |  | 1 | The number of images to generate. (min 1, max 4) |
| `seed` | integer \| null |  |  | The seed for the random number generator. |
| `aspect_ratio` | "auto" \| "21:9" \| "16:9" \| "3:2" \| "4:3" \| "5:4" \| "1:1" \| "4:5" \| "3:4" \| "2:3" \| "9:16" \| "4:1" \| "1:4" \| "8:1" \| "1:8" \| null |  | "auto" | The aspect ratio of the generated image. Supports extreme ratios: 4:1, 1:4, 8:1, 1:8. |
| `output_format` | "jpeg" \| "png" \| "webp" |  | "png" | The format of the generated image. |
| `safety_tolerance` | "1" \| "2" \| "3" \| "4" \| "5" \| "6" |  | "4" | The safety tolerance level for content moderation. 1 is the most strict (blocks most content), 6 is the least strict. |
| `sync_mode` | boolean |  | false | If `True`, the media will be returned as a data URI and the output data won't be available in the request history. |
| `image_urls` | string[] |  |  | Optional reference image URLs (up to 14) to combine with the video context. (max items 14) |
| `video_url` | string | **yes** |  | Video to use as multimodal input context. Accepts an http(s)/data URL to a video file (max 15MB) or a YouTube URL. |
| `system_prompt` | string |  | "" | Optional system instruction that steers the model's persona and output style. (max length 50000) |
| `resolution` | "1K" \| "2K" \| "4K" \| "8K" |  | "1K" | The resolution of the image to generate. Tiers are by pixel area, so 8K at 16:9 is 10880x6120. An 8K image in the default `png` output format is about 100 MB; `jpeg` is roughly half that and returns sooner. Google notes that 4K and 8K at the `high` thinking level can take several minutes. |
| `limit_generations` | boolean |  | true | Limit generations per round to 1 image. |
| `enable_web_search` | boolean |  | false | Enable web search grounding for the generation. |
| `thinking_level` | "minimal" \| "medium" \| "high" \| null |  | "medium" | How much the model reasons before generating. |

### Output

| Field | Type | Description |
|---|---|---|
| `images` | object (ImageFile)[] | The edited images. Example: `[{"content_type":"image/png","file_name":"nano-banana-multi-edit-output.png","url":"https://storage.googleapis.com/falserverless/example_outputs/nano-banana-multi-edit-output.png"}]` |
| `description` | string | The description of the generated images. |

Full JSON Schema: `schemas/google__nano-banana-3__video-to-image.json` (input and output, exactly as fal publishes them).

