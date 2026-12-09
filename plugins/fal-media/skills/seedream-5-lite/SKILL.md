---
name: seedream-5-lite
description: "Generate or edit images with ByteDance Seedream 5.0 Lite on fal.ai (bytedance/seedream/v5/lite/text-to-image, bytedance/seedream/v5/lite/edit). Use when the user asks for Seedream / Seedream 5.0 Lite, or wants several images per prompt or edits that combine up to 10 input images. Holds the full input/output schema of both endpoints."
---

# Seedream 5.0 Lite (ByteDance) — image generation and editing

Generated from fal's own API (`tools/build-skills.mjs`) — field lists and `schemas/*.json` are fal's schemas as fal publishes them.

## When to use which endpoint

- Text to image: `bytedance/seedream/v5/lite/text-to-image`.
- Edit or combine images (`image_urls`, referred to in the prompt as Figure 1, Figure 2…): `bytedance/seedream/v5/lite/edit`.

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

### `Image`

| Field | Type | Description |
|---|---|---|
| `url` | string | The URL where the file can be downloaded from. |
| `content_type` | string \| null | The mime type of the file. Example: `"image/png"` |
| `file_name` | string \| null | The name of the file. It will be auto-generated if not provided. Example: `"z9RV14K95DvU.png"` |
| `file_size` | integer \| null | The size of the file in bytes. Example: `4404019` |
| `width` | integer \| null | The width of the image in pixels. Example: `1024` |
| `height` | integer \| null | The height of the image in pixels. Example: `1024` |

## `bytedance/seedream/v5/lite/text-to-image`

**Seedream** · text-to-image — Text to Image endpoint for the fast Lite version of Seedream 5.0, supporting high quality intelligent text-to-image generation.

**Price** (fal's model page): $0.035 per images

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" run bytedance/seedream/v5/lite/text-to-image --input '{"prompt":"Isometric cozy bedroom, soft light"}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `prompt` | string | **yes** |  | The text prompt used to generate the image Example: `"Realistic DSLR photograph of anthropomorphic Penkingese dog enjoying a bowl of ramen on the Great Wall of China with the words \"Seedream 5.0 Lite available on fal\" visible at the top."` |
| `image_size` | object (SeedreamLiteImageSize) \| "square_hd" \| "square" \| "portrait_4_3" \| "portrait_16_9" \| "landscape_4_3" \| "landscape_16_9" \| "auto_2K" \| "auto_3K" \| "auto_4K" |  | "auto_2K" | The size of the generated image. Custom dimensions within the provider's pixel and aspect limits are sent unchanged. Other sizes use compatible scaling. The provider's native pixel range is 2560x1440 to 4096x4096, with aspect ratio between 1/16 and 16. |
| `image_size.width` | integer |  | 512 | The width of the generated image. (max 16384, > 0) |
| `image_size.height` | integer |  | 512 | The height of the generated image. (max 16384, > 0) |
| `num_images` | integer |  | 1 | Number of separate model generations to be run with the prompt. (min 1, max 6) |
| `max_images` | integer |  | 1 | Maximum images per generation in sequential mode. Ignored when sequential generation is disabled. Combined input references and outputs per generation cannot exceed 15. (min 1, max 15) |
| `sync_mode` | boolean |  | false | If `True`, the media will be returned as a data URI and the output data won't be available in the request history. |
| `enable_safety_checker` | boolean |  | true | If set to true, the safety checker will be enabled. Disabling it requires account authorization; unauthorized requests are always checked. Example: `true` |
| `output_format` | "jpeg" \| "png" |  | "jpeg" | The file format of the generated images. |
| `watermark` | boolean |  | false | Whether to add the provider's visible watermark. |
| `sequential_image_generation` | "auto" \| "disabled" \| null |  |  | Generate related images with `auto`, or one image per generation with `disabled`. When omitted, values of `max_images` above one enable `auto`. |
| `return_byteplus_urls` | boolean |  | false | If set to true returns seedance-2 trusted URLs. Please note these urls expire in 24 hours. |

### Output

| Field | Type | Description |
|---|---|---|
| `images` | object (Image)[] | Generated images Example: `[{"url":"https://v3b.fal.media/files/b/0a8fbf48/fv693UaOADKqnujJRZN90_4518fc5e1fed4fb29963b22a8cc3d5a6.png"}]` |
| `seed` | integer | Seed used for generation. Example: `42` |

Full JSON Schema: `schemas/bytedance__seedream__v5__lite__text-to-image.json` (input and output, exactly as fal publishes them).

## `bytedance/seedream/v5/lite/edit`

**Seedream** · image-to-image — Image editing endpoint for the fast Lite version of Seedream 5.0, supporting high quality intelligent image editing with multiple inputs.

**Price** (fal's model page): $0.035 per images

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" run bytedance/seedream/v5/lite/edit --input '{"prompt":"Put the product from Figure 1 on the table in Figure 2","image_urls":["https://example.com/product.png","https://example.com/table.png"]}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `prompt` | string | **yes** |  | The text prompt used to edit the image Example: `"Replace the product in Figure 1 with that in Figure 2. Seamlessly render logo in Figure 3 into the product design, in frosted glass texture. Remove any extra text in Figure 1, and design a catchy tagline for the perfume."` |
| `image_size` | object (SeedreamLiteImageSize) \| "square_hd" \| "square" \| "portrait_4_3" \| "portrait_16_9" \| "landscape_4_3" \| "landscape_16_9" \| "auto_2K" \| "auto_3K" \| "auto_4K" |  | "auto_2K" | The size of the generated image. Custom dimensions within the provider's pixel and aspect limits are sent unchanged. Other sizes use compatible scaling. The provider's native pixel range is 2560x1440 to 4096x4096, with aspect ratio between 1/16 and 16. |
| `image_size.width` | integer |  | 512 | The width of the generated image. (max 16384, > 0) |
| `image_size.height` | integer |  | 512 | The height of the generated image. (max 16384, > 0) |
| `num_images` | integer |  | 1 | Number of separate model generations to be run with the prompt. (min 1, max 6) |
| `max_images` | integer |  | 1 | Maximum images per generation in sequential mode. Ignored when sequential generation is disabled. Combined input references and outputs per generation cannot exceed 15. (min 1, max 15) |
| `sync_mode` | boolean |  | false | If `True`, the media will be returned as a data URI and the output data won't be available in the request history. |
| `enable_safety_checker` | boolean |  | true | If set to true, the safety checker will be enabled. Disabling it requires account authorization; unauthorized requests are always checked. Example: `true` |
| `output_format` | "jpeg" \| "png" |  | "jpeg" | The file format of the generated images. |
| `watermark` | boolean |  | false | Whether to add the provider's visible watermark. |
| `sequential_image_generation` | "auto" \| "disabled" \| null |  |  | Generate related images with `auto`, or one image per generation with `disabled`. When omitted, values of `max_images` above one enable `auto`. |
| `image_urls` | string[] | **yes** |  | List of URLs of input images for editing. When more than 10 references are provided, only the last 10 are used. Example: `["https://v3b.fal.media/files/b/0a8f9936/KOsb_qPB_W0ZJ0Ee2OsnU_586e2892841d46f09049ee7199b303d3.png","https://v3b.fal.media/files/b/0a8f994e/JroWTogO6jOTFk9b6B3XM_591ca38cef2f44bbba2843cbf80fb1b2.png","https://v3b.fal.media/files/b/0a8f9960/Q6pzwXAiFaFPOpSScoE-D_0eca5db19e5242739f127efe49b38922.png"]` |

### Output

| Field | Type | Description |
|---|---|---|
| `images` | object (Image)[] | Generated images Example: `[{"url":"https://v3b.fal.media/files/b/0a8fbf56/wu9vcxO3xO6lkHv5zdiIs_7aa8564f6e4f4cc795ecb8e923deb2fb.png"}]` |
| `seed` | integer | Seed used for generation. Example: `42` |

Full JSON Schema: `schemas/bytedance__seedream__v5__lite__edit.json` (input and output, exactly as fal publishes them).

