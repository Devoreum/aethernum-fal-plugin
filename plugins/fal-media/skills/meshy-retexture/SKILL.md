---
name: meshy-retexture
description: "Retexture an existing 3D model with Meshy 7 on fal.ai (meshy/v7/retexture): new textures/PBR maps from a text or image style prompt, keeping the geometry. Use when the user wants to repaint, restyle or re-texture a 3D model. Holds the full input/output schema."
---

# Meshy 7 retexture — repaint an existing 3D model

Generated from fal's own API (`tools/build-skills.mjs`) — field lists and `schemas/*.json` are fal's schemas as fal publishes them.

## When to use which endpoint

- Repaint an existing model (`model_url`) from a text or image style: `meshy/v7/retexture`.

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

### `File`

| Field | Type | Description |
|---|---|---|
| `url` | string | The URL where the file can be downloaded from. |
| `content_type` | string \| null | The mime type of the file. Example: `"image/png"` |
| `file_name` | string \| null | The name of the file. It will be auto-generated if not provided. Example: `"z9RV14K95DvU.png"` |
| `file_size` | integer \| null | The size of the file in bytes. Example: `4404019` |

## `meshy/v7/retexture`

**Meshy 7 Retexture** · 3d-to-3d — Meshy 7 retexture applies new textures to an existing 3D model from a text prompt or a reference image, with optional PBR maps.

**Price** (fal's model page): Your request will cost **$0.30** per retextured model at 2K or 4K resolution, or **$0.45** at 8K resolution. PBR maps are included at no extra cost.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" submit meshy/v7/retexture --input '{"model_url":"https://example.com/chest.glb","text_style_prompt":"Weathered oak with rusty iron bands"}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `model_url` | string | **yes** |  | URL or base64 data URI of a 3D model to texture. Supports .glb, .gltf, .obj, .fbx, .stl formats. Can be a publicly accessible URL or data URI with MIME type application/octet-stream. Example: `"https://v3b.fal.media/files/b/penguin/DId89qXLu6BXu09RFAwAV_model.glb"` |
| `text_style_prompt` | string \| null |  |  | Describe your desired texture style using text. Maximum 800 characters. Required if image_style_url is not provided. (max length 800) Example: `"red and black chest"` |
| `image_style_url` | string \| null |  |  | 2D image to guide the texturing process. Supports .jpg, .jpeg, .png, and .webp formats. Required if text_style_prompt is not provided. If both are provided, image_style_url takes precedence. |
| `texture_resolution` | "2k" \| "4k" \| "8k" |  | "2k" | Base color resolution: 2k (2048), 4k (4096), or 8k (8192). 4k and 8k require Meshy 6 or 7. At 8k, PBR maps are 4k and no emission map is generated. |
| `enable_original_uv` | boolean |  | true | Use the original UV mapping of the model instead of generating new UVs. If the model has no original UV, output quality may be reduced. |
| `enable_pbr` | boolean |  | false | Generate PBR Maps (metallic, roughness, normal) in addition to base color. |
| `enable_safety_checker` | boolean |  | true | If set to true, input data will be checked for safety before processing. |

### Output

| Field | Type | Description |
|---|---|---|
| `model_glb` | object (File) | Retextured 3D object in GLB format. Example: `{"content_type":"model/gltf-binary","file_name":"model.glb","file_size":4097640,"url":"https://v3b.fal.media/files/b/tiger/pU0TtsRTxXM6VnKEYTHSV_model.glb"}` |
| `thumbnail` | object (File) \| null | Preview thumbnail of the retextured model Example: `{"content_type":"image/png","file_name":"preview.png","file_size":124859,"url":"https://v3b.fal.media/files/b/lion/jFrzgIJMbaPQi_4HCEa8u_preview.png"}` |
| `model_urls` | object (ModelUrls) | URLs for different 3D model formats Example: `{"fbx":{"content_type":"application/octet-stream","file_name":"model.fbx","file_size":4713692,"url":"https://v3b.fal.media/files/b/rabbit/agzKf8N8zeVnteg72NiF4_model.fbx"},"glb":{"content_type":"model/gltf-binary","file_name":"model.glb","file_size":4097640,"url":"https://v3b.fal.media/files/b/tiger/pU0TtsRTxXM6VnKEYTHSV_model.glb"},"obj":{"content_type":"model/obj","file_name":"model.obj","file_size":2964508,"url":"https://v3b.fal.media/files/b/zebra/M5aK_b6vKH7KeGCZoSLq7_model.obj"},"usdz":{"content_type":"model/vnd.usdz+zip","file_name":"model.usdz","file_size":3886518,"url":"https://v3b.fal.media/files/b/panda/4ItUhLHiH4foEw30qcWZv_model.usdz"}}` |
| `model_urls.glb` | object (File) \| null | GLB format 3D model |
| `model_urls.fbx` | object (File) \| null | FBX format 3D model |
| `model_urls.obj` | object (File) \| null | OBJ format 3D model |
| `model_urls.usdz` | object (File) \| null | USDZ format 3D model |
| `model_urls.blend` | object (File) \| null | Blender format 3D model |
| `model_urls.stl` | object (File) \| null | STL format 3D model |
| `texture_urls` | object (TextureFiles)[] | Array of texture file objects Example: `[{"base_color":{"content_type":"image/png","file_name":"texture_0.png","file_size":3455709,"url":"https://v3b.fal.media/files/b/zebra/opBcVy7AK-GOlCTUz-_GZ_texture_0.png"}}]` |
| `texture_urls[].base_color` | object (File) | Base color texture |
| `texture_urls[].metallic` | object (File) \| null | Metallic texture (PBR) |
| `texture_urls[].normal` | object (File) \| null | Normal texture (PBR) |
| `texture_urls[].roughness` | object (File) \| null | Roughness texture (PBR) |
| `text_style_prompt` | string \| null | The text prompt used for texturing (if provided) Example: `"red and black chest"` |
| `image_style_url` | string \| null | The image URL used for texturing (if provided) |

Full JSON Schema: `schemas/meshy__v7__retexture.json` (input and output, exactly as fal publishes them).

