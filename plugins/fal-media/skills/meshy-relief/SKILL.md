---
name: meshy-relief
description: "Turn an image into a 3D relief model with Meshy on fal.ai (meshy/relief). Use when the user wants a relief, embossed or bas-relief 3D model (coins, plaques, signs, carvings) from an image. Holds the full input/output schema."
---

# Meshy relief — image to 3D relief

Generated from fal's own API (`tools/build-skills.mjs`) — field lists and `schemas/*.json` are fal's schemas as fal publishes them.

## When to use which endpoint

- An image to a 3D relief: `meshy/relief`.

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

## `meshy/relief`

**Meshy Relief** · image-to-3d — Meshy Relief converts an image into a 3D relief model with a raised surface and a flat back.

**Price** (fal's model page): Your request will cost **$0.80** per generation.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" submit meshy/relief --input '{"image_url":"https://example.com/logo.png"}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `image_url` | string | **yes** |  | Photo to turn into a relief. Works best with one clear subject on a plain background. JPG, PNG or WebP up to 20 MB. Example: `"https://v3b.fal.media/files/b/zebra/3osHJDI8IZ2wl6sGtEUeB_image.png"` |
| `variant` | "low" \| "high" |  | "low" | Relief depth. 'low' gives slight depth and finer detail (patterns, badges, seals); 'high' gives bold, sculptural depth (pets, portraits, characters). |
| `should_generate_model` | boolean |  | true | Generate the STL and GLB relief models. Set to false to return only the 16-bit depth map. |
| `size_mm` | number |  | 60 | Length of the photo's long side in millimeters, measured flat before any bend. (min 20, max 250) |
| `carving_mode` | "emboss" \| "engrave" |  | "emboss" | 'emboss' makes the nearer parts stand out; 'engrave' inverts the depth so they are cut in. |
| `carving_depth_mm` | number \| null |  |  | Carving depth in millimeters. Defaults to 3 for 'low' and 6 for 'high'. (min 0, max 60) |
| `remove_base` | boolean |  | false | Cut away the background and build no base plate. A high removal_threshold, or a carving depth of 0, can produce an empty model. |
| `removal_threshold` | number \| null |  |  | Only used with remove_base. Depth below which the background is cut, on the depth map's 0-1 scale. Defaults to 0.01. (min 0.01, max 1) |
| `base_thickness_mm` | number \| null |  |  | Base plate thickness in millimeters. Defaults to 1. Not allowed with remove_base. (min 0.1, max 10) |
| `bend_mode` | "off" \| "convex" \| "concave" |  | "off" | Bend the relief into a convex or concave curve. |
| `bend_axis` | "xz" \| "yz" |  | "xz" | Bend axis: 'xz' curls the left and right edges, 'yz' the top and bottom. |
| `bend_angle` | number |  | 60 | Bend angle in degrees. Under 1 stays flat. (min 0, max 360) |
| `mesh_resolution` | integer |  | 1024 | Mesh points along the long side. At 2048, files reach about 150 MB (GLB) and 300 MB (STL), and a bend can push the STL to about 800 MB. (min 512, max 2048) |
| `enable_safety_checker` | boolean |  | true | If set to true, input data will be checked for safety before processing. |

### Output

| Field | Type | Description |
|---|---|---|
| `depth_map` | object (File) | 16-bit grayscale depth map (PNG, 2K). |
| `model_glb` | object (File) \| null | Relief model in GLB format. Absent when should_generate_model is false. |
| `model_urls` | object (ModelUrls) | Relief model files (GLB and STL). Empty when should_generate_model is false. |
| `model_urls.glb` | object (File) \| null | GLB format 3D model |
| `model_urls.fbx` | object (File) \| null | FBX format 3D model |
| `model_urls.obj` | object (File) \| null | OBJ format 3D model |
| `model_urls.usdz` | object (File) \| null | USDZ format 3D model |
| `model_urls.blend` | object (File) \| null | Blender format 3D model |
| `model_urls.stl` | object (File) \| null | STL format 3D model |
| `thumbnail` | object (File) \| null | Preview image of the relief. |

Full JSON Schema: `schemas/meshy__relief.json` (input and output, exactly as fal publishes them).

