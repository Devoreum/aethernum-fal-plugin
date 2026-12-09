---
name: meshy-7-5
description: "Make 3D models with Meshy 7.5 on fal.ai: text to 3D (meshy/v7.5/text-to-3d), image to 3D (meshy/v7.5/image-to-3d) and multi-image to 3D (meshy/v7.5/multi-image-to-3d), with built-in rigging and animation. Use only when the user asks for Meshy 7.5 (Meshy 7.1 in the meshy-7-1 skill is the default). Holds the full input/output schema of all three endpoints."
---

# Meshy 7.5 — text to 3D, image to 3D, multi-image to 3D (with built-in rigging)

Generated from fal's own API (`tools/build-skills.mjs`) — field lists and `schemas/*.json` are fal's schemas as fal publishes them.

## When to use which endpoint

- Only when the user asks for Meshy 7.5; otherwise use the `meshy-7-1` skill.
- From a text prompt: `meshy/v7.5/text-to-3d`.
- From one image: `meshy/v7.5/image-to-3d`.
- From 1–4 views of the same object: `meshy/v7.5/multi-image-to-3d`.
- 3D jobs take minutes: use `submit` + `result` (see How to run) rather than one long `run`.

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

## `meshy/v7.5/text-to-3d`

**Meshy 7.5 Text to 3D** · text-to-3d — Meshy 7.5 generates detailed 3D models from text descriptions, translating object shapes, structural details, and surface ornamentation into geometry.

**Price** (fal's model page): A base model without textures costs $0.80. Adding 2K or 4K textures brings the total to $1.20, or $1.40 with 8K textures. Optional Ultra geometry adds $0.20, low-poly generation adds $0.40, auto-rigging adds $0.20, and animation adds $0.12 per action. A model with 2K textures, low-poly generation, auto-rigging, and one animation costs $1.92.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" submit meshy/v7.5/text-to-3d --input '{"prompt":"A low-poly fantasy sword"}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `prompt` | string | **yes** |  | Describe what kind of object the 3D model is. Maximum 800 characters. (max length 800) Example: `"A rustic, antique wooden treasure chest with a curved, domed lid, constructed from weathered, dark brown planks exhibiting prominent wood grain and subtle distress. It's heavily reinforced with broad, dark grey, oxidized metal bands secured by numerous circular rivets. Ornate, dark iron decorative elements featuring swirling foliate patterns and dragon motifs adorn the corners and lid. A prominent, circular, intricately carved metal lock plate with a central keyhole dominates the front, flanked by two large, dark metallic pull rings."` |
| `mode` | "preview" \| "full" |  | "full" | Generation mode. 'preview' returns untextured geometry only; 'full' generates and textures the model in a single Meshy v2 call. |
| `topology` | "quad" \| "triangle" |  | "triangle" | Specify the topology of the generated model when should_remesh is true. Quad for smooth surfaces, Triangle for detailed geometry. |
| `target_polycount` | integer |  | 30000 | Target number of polygons when should_remesh is true and decimation_mode is unset. (min 100, max 300000) |
| `enable_pbr` | boolean |  | false | Generate PBR Maps (metallic, roughness, normal) in addition to base color (only used in 'full' mode). |
| `pose_mode` | "a-pose" \| "t-pose" \| "" |  | "" | Pose mode for the generated model. 'a-pose' generates an A-pose, 't-pose' generates a T-pose, empty string for no specific pose. |
| `enable_prompt_expansion` | boolean |  | false | Whether to enable prompt expansion. This will use a large language model to expand the prompt with additional details while maintaining the original meaning. |
| `texture_prompt` | string \| null |  |  | Additional text prompt to guide the texturing process (only used in 'full' mode). Maximum 800 characters. Cannot be combined with texture_image_url. (max length 800) |
| `texture_image_url` | string \| null |  |  | 2D image to guide the texturing process (only used in 'full' mode). Cannot be combined with texture_prompt. |
| `texture_model` | "meshy-7" \| "meshy-n1" \| "meshy-6-lite" \| null |  |  | Model that textures the generated mesh in 'full' mode. Leave unset to use meshy-7. Ignored in 'preview' mode. meshy-n1 makes a 2K base color texture from a reference image only (rejecting texture_prompt, enable_pbr, 4k/8k texture_resolution, and quad topology with remeshing); Meshy 7.5 stores a reference image from the prompt when texture_image_url is omitted. meshy-6-lite supports 2k textures only. |
| `enable_rigging` | boolean |  | false | Automatically rig the generated model as a humanoid character (only used in 'full' mode). Includes basic walking and running animations. |
| `rigging_height_meters` | number |  | 1.7 | Approximate height of the character in meters. Only used when enable_rigging is true. (> 0) |
| `skeleton_template` | "mixamo" \| "ue5_mannequin" \| "unity_humanoid" \| "maya_human_ik" \| "blender_rigify_basic_human" \| "max_biped" \| "cc5_hd_neutral_base" \| "daz_genesis9" \| "meshyrig" \| null |  |  | Skeleton template for the rig. Animations made from the rig use the same skeleton. Leave unset for Meshy's default skeleton (meshyrig). Some models can only be rigged on meshyrig without fingers; those requests fail with a 422. Only used when enable_rigging is true. |
| `include_fingers` | boolean |  | false | Rig the character's fingers. Works with any skeleton template. Only used when enable_rigging is true. |
| `enable_animation` | boolean |  | false | Apply an animation preset to the rigged model. Requires enable_rigging to be true. |
| `animation_action_id` | integer |  | 92 | Animation preset ID from Meshy's library. Only used when enable_animation is true; in that case it must be in [0, 696] (``0`` is the "Idle" preset) and is otherwise rejected with a 422. See https://docs.meshy.ai/en/api/animation-library for available action IDs. Example: `92` |
| `enable_safety_checker` | boolean |  | true | If set to true, input data will be checked for safety before processing. |
| `add_low_poly` | boolean |  | false | Also generate a low-poly model with UVs and a normal map, but no color textures. Adds cost; not billed if Meshy cannot produce it. |
| `low_poly_detail` | "high" \| "low" \| null |  |  | Low-poly detail. 'low' (Meshy's default) keeps fewer faces; 'high' stays closer to the original. Requires add_low_poly. |
| `low_poly_target_formats` | "glb" \| "fbx" \| "usdz"[] \| null |  |  | Low-poly file formats. GLB is always included; FBX and USDZ can delay completion by a minute or more. Requires add_low_poly. (max items 3) |
| `geometry_resolution` | "standard" \| "2k" \| "4k" \| null |  |  | Geometry resolution: 'standard', '2k' (Ultra 2048^3), or '4k' (Ultra 4096^3). Both '2k' and '4k' add 0.25 units (+5 Meshy credits). |
| `should_remesh` | boolean |  | false | Whether to enable the remesh phase. Defaults to false on Meshy 7.5 to preserve full high-poly mesh detail. |
| `texture_resolution` | "2k" \| "4k" \| "8k" |  | "2k" | Base color texture resolution: '2k' (2048x2048), '4k' (4096x4096), or '8k' (8192x8192). '4k' and '8k' require the Meshy 7 texture model (default on v7.5); '8k' adds 0.25 units (+5 Meshy credits). Ignored when untextured. |
| `target_formats` | "glb" \| "obj" \| "fbx" \| "stl" \| "usdz" \| "3mf"[] \| null |  |  | 3D file formats to generate for the main model. Omit to generate every default format (glb, obj, fbx, stl, usdz). '3mf' is generated only when listed. (min items 1, max items 6) |
| `decimation_mode` | 1 \| 2 \| 3 \| 4 \| null |  |  | Adaptive face count level when should_remesh is true: 1 (ultra), 2 (high), 3 (medium), or 4 (low). Overrides target_polycount when set. |
| `auto_size` | boolean |  | false | Estimate the object's real-world height with AI vision and resize the main model to it. Does not affect the low-poly model. |
| `origin_at` | "bottom" \| "center" \| null |  |  | Where to place the model's origin when auto_size is true: 'bottom' or 'center'. Requires auto_size to be true. |
| `alpha_thumbnail` | boolean |  | false | Also render a preview image with a transparent background (RGBA), returned in alpha_thumbnail. |
| `thumbnail_resolution` | 512 \| 1024 |  | 512 | Width and height in pixels of generated preview images (512 or 1024). |

### Output

| Field | Type | Description |
|---|---|---|
| `animation_glb` | object (File) \| null | Animated 3D model in GLB format. Only present when enable_animation is true. |
| `animation_fbx` | object (File) \| null | Animated 3D model in FBX format. Only present when enable_animation is true. |
| `model_glb` | object (File) | Generated 3D object in GLB format. Example: `{"content_type":"model/gltf-binary","file_name":"model.glb","file_size":9314028,"url":"https://v3b.fal.media/files/b/penguin/DId89qXLu6BXu09RFAwAV_model.glb"}` |
| `thumbnail` | object (File) \| null | Preview thumbnail of the generated model Example: `{"content_type":"image/png","file_name":"preview.png","file_size":173792,"url":"https://v3b.fal.media/files/b/koala/6LJISu4ilkZXcdOETwl_d_preview.png"}` |
| `model_urls` | object (ModelUrlsWith3MF) | URLs for different 3D model formats |
| `model_urls.glb` | object (File) \| null | GLB format 3D model |
| `model_urls.fbx` | object (File) \| null | FBX format 3D model |
| `model_urls.obj` | object (File) \| null | OBJ format 3D model |
| `model_urls.usdz` | object (File) \| null | USDZ format 3D model |
| `model_urls.blend` | object (File) \| null | Blender format 3D model |
| `model_urls.stl` | object (File) \| null | STL format 3D model |
| `model_urls.3mf` | object (File) \| null | 3MF format 3D model. Present only when target_formats includes '3mf'. |
| `texture_urls` | object (TextureFiles)[] | Array of texture file objects Example: `[{"base_color":{"content_type":"image/png","file_name":"texture_0.png","file_size":4254502,"url":"https://v3b.fal.media/files/b/panda/DoPKAuZY0tTjnr6C9ee-Q_texture_0.png"}}]` |
| `texture_urls[].base_color` | object (File) | Base color texture |
| `texture_urls[].metallic` | object (File) \| null | Metallic texture (PBR) |
| `texture_urls[].normal` | object (File) \| null | Normal texture (PBR) |
| `texture_urls[].roughness` | object (File) \| null | Roughness texture (PBR) |
| `seed` | integer \| null | The seed used for generation Example: `4002110719` |
| `prompt` | string | The text prompt used for generation Example: `"A rustic, antique wooden treasure chest with a curved, domed lid, constructed from weathered, dark brown planks exhibiting prominent wood grain and subtle distress. It's heavily reinforced with broad, dark grey, oxidized metal bands secured by numerous circular rivets. Ornate, dark iron decorative elements featuring swirling foliate patterns and dragon motifs adorn the corners and lid. A prominent, circular, intricately carved metal lock plate with a central keyhole dominates the front, flanked by two large, dark metallic pull rings."` |
| `actual_prompt` | string \| null | The actual prompt used if prompt expansion was enabled |
| `rigged_character_glb` | object (File) \| null | Rigged character in GLB format. Only present when enable_rigging is true. |
| `rigged_character_fbx` | object (File) \| null | Rigged character in FBX format. Only present when enable_rigging is true. |
| `basic_animations` | object (BasicAnimations) \| null | Basic walking and running animations. Only present when enable_rigging is true. |
| `basic_animations.walking_glb` | object (File) \| null | Walking animation in GLB format |
| `basic_animations.walking_fbx` | object (File) \| null | Walking animation in FBX format |
| `basic_animations.walking_armature_glb` | object (File) \| null | Walking armature only in GLB format |
| `basic_animations.running_glb` | object (File) \| null | Running animation in GLB format |
| `basic_animations.running_fbx` | object (File) \| null | Running animation in FBX format |
| `basic_animations.running_armature_glb` | object (File) \| null | Running armature only in GLB format |
| `rig_task_id` | string \| null | Rigging task ID. Only present when enable_rigging is true. |
| `alpha_thumbnail` | object (File) \| null | Preview thumbnail with a transparent background (RGBA). Only present when alpha_thumbnail is true. |
| `low_poly` | object (LowPolyModel) \| null | Low-poly model. Only present when add_low_poly is true and Meshy made it. |
| `low_poly.model_glb` | object (File) | Low-poly model in GLB format. |
| `low_poly.model_urls` | object (ModelUrls) | Low-poly model in each requested format. |
| `low_poly.model_urls.glb` | object (File) \| null | GLB format 3D model |
| `low_poly.model_urls.fbx` | object (File) \| null | FBX format 3D model |
| `low_poly.model_urls.obj` | object (File) \| null | OBJ format 3D model |
| `low_poly.model_urls.usdz` | object (File) \| null | USDZ format 3D model |
| `low_poly.model_urls.blend` | object (File) \| null | Blender format 3D model |
| `low_poly.model_urls.stl` | object (File) \| null | STL format 3D model |
| `low_poly.thumbnail` | object (File) \| null | Untextured preview of the low-poly model. |
| `low_poly.task_id` | string | Meshy low-poly task ID. |

Full JSON Schema: `schemas/meshy__v7.5__text-to-3d.json` (input and output, exactly as fal publishes them).

## `meshy/v7.5/image-to-3d`

**Meshy 7.5 Image to 3D** · image-to-3d — Meshy 7.5 generates detailed 3D models from a single reference image, reconstructing object shapes, surface details, and raised or engraved lettering as geometry.

**Price** (fal's model page): A base model without textures costs $0.80. Adding 2K or 4K textures brings the total to $1.20, or $1.40 with 8K textures. Optional Ultra geometry adds $0.20, low-poly generation adds $0.40, auto-rigging adds $0.20, and animation adds $0.12 per action. A model with 2K textures, low-poly generation, auto-rigging, and one animation costs $1.92.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" submit meshy/v7.5/image-to-3d --input '{"image_url":"https://example.com/character.png"}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `image_url` | string | **yes** |  | Image URL or base64 data URI for 3D model creation. Supports .jpg, .jpeg, and .png formats. Also supports AVIF and HEIF formats which will be automatically converted. Example: `"https://storage.googleapis.com/falserverless/example_inputs/dog.png"` |
| `model_type` | "standard" |  | "standard" | Type of 3D mesh generation. Only 'standard' is supported; Smart Topology has its own endpoints (/t2.5 and /t2). |
| `topology` | "quad" \| "triangle" |  | "triangle" | Specify the topology of the generated model. Quad for smooth surfaces, Triangle for detailed geometry. |
| `target_polycount` | integer |  | 30000 | Target number of polygons in the generated model. (min 100, max 300000) |
| `symmetry_mode` | "off" \| "auto" \| "on" |  | "auto" | Controls symmetry behavior during model generation. Off disables symmetry, Auto determines it automatically, On enforces symmetry. |
| `should_remesh` | boolean |  | false | Whether to enable the remesh phase. Defaults to false on Meshy 7.5 to preserve full high-poly mesh detail. |
| `should_texture` | boolean |  | true | Whether to generate textures |
| `texture_model` | "meshy-7" \| "meshy-n1" \| "meshy-6-lite" \| null |  |  | Model that textures the generated mesh, in the same task. Leave unset to use the endpoint model's default texture model. Ignored when should_texture is false. meshy-n1 makes a 2K base color texture from reference images only: it rejects texture_prompt, enable_pbr, and quad topology with remeshing. With meshy-n1, texture_image_url is used as the front view, or the input image when it is unset. |
| `enable_pbr` | boolean |  | false | Generate PBR Maps (metallic, roughness, normal) in addition to base color |
| `is_a_t_pose` | boolean |  | false | Deprecated: use pose_mode instead. When true, generates a T-pose model. |
| `pose_mode` | "a-pose" \| "t-pose" \| "" |  | "" | Pose mode for the generated model. 'a-pose' generates an A-pose, 't-pose' generates a T-pose, empty string for no specific pose. |
| `texture_prompt` | string \| null |  |  | Text prompt to guide the texturing process. Maximum 800 characters. (max length 800) |
| `texture_image_url` | string \| null |  |  | 2D image to guide the texturing process |
| `enable_rigging` | boolean |  | false | Automatically rig the generated model as a humanoid character. Includes basic walking and running animations. Best results with humanoid characters that have clearly defined limbs. |
| `rigging_height_meters` | number |  | 1.7 | Approximate height of the character in meters. Only used when enable_rigging is true. (> 0) |
| `skeleton_template` | "mixamo" \| "ue5_mannequin" \| "unity_humanoid" \| "maya_human_ik" \| "blender_rigify_basic_human" \| "max_biped" \| "cc5_hd_neutral_base" \| "daz_genesis9" \| "meshyrig" \| null |  |  | Skeleton template for the rig. Animations made from the rig use the same skeleton. Leave unset for Meshy's default skeleton (meshyrig). Some models can only be rigged on meshyrig without fingers; those requests fail with a 422. Only used when enable_rigging is true. |
| `include_fingers` | boolean |  | false | Rig the character's fingers. Works with any skeleton template. Only used when enable_rigging is true. |
| `enable_animation` | boolean |  | false | Apply an animation preset to the rigged model. Requires enable_rigging to be true. |
| `animation_action_id` | integer |  | 92 | Animation preset ID from Meshy's library. Only used when enable_animation is true; in that case it must be in [0, 696] (``0`` is the "Idle" preset) and is otherwise rejected with a 422. See https://docs.meshy.ai/en/api/animation-library for available action IDs. Example: `92` |
| `enable_safety_checker` | boolean |  | true | If set to true, input data will be checked for safety before processing. |
| `add_low_poly` | boolean |  | false | Also generate a low-poly model with UVs and a normal map, but no color textures. Adds cost; not billed if Meshy cannot produce it. |
| `low_poly_detail` | "high" \| "low" \| null |  |  | Low-poly detail. 'low' (Meshy's default) keeps fewer faces; 'high' stays closer to the original. Requires add_low_poly. |
| `low_poly_target_formats` | "glb" \| "fbx" \| "usdz"[] \| null |  |  | Low-poly file formats. GLB is always included; FBX and USDZ can delay completion by a minute or more. Requires add_low_poly. (max items 3) |
| `geometry_resolution` | "standard" \| "2k" \| "4k" \| null |  |  | Geometry resolution: 'standard', '2k' (Ultra 2048^3), or '4k' (Ultra 4096^3). Both '2k' and '4k' add 0.25 units (+5 Meshy credits). |
| `texture_resolution` | "2k" \| "4k" \| "8k" |  | "2k" | Base color texture resolution: '2k' (2048x2048), '4k' (4096x4096), or '8k' (8192x8192). '4k' and '8k' require the Meshy 7 texture model (default on v7.5); '8k' adds 0.25 units (+5 Meshy credits). Ignored when untextured. |
| `target_formats` | "glb" \| "obj" \| "fbx" \| "stl" \| "usdz" \| "3mf"[] \| null |  |  | 3D file formats to generate for the main model. Omit to generate every default format (glb, obj, fbx, stl, usdz). '3mf' is generated only when listed. (min items 1, max items 6) |
| `decimation_mode` | 1 \| 2 \| 3 \| 4 \| null |  |  | Adaptive face count level when should_remesh is true: 1 (ultra), 2 (high), 3 (medium), or 4 (low). Overrides target_polycount when set. |
| `auto_size` | boolean |  | false | Estimate the object's real-world height with AI vision and resize the main model to it. Does not affect the low-poly model. |
| `origin_at` | "bottom" \| "center" \| null |  |  | Where to place the model's origin when auto_size is true: 'bottom' or 'center'. Requires auto_size to be true. |
| `alpha_thumbnail` | boolean |  | false | Also render a preview image with a transparent background (RGBA), returned in alpha_thumbnail. |
| `thumbnail_resolution` | 512 \| 1024 |  | 512 | Width and height in pixels of generated preview images (512 or 1024). |
| `save_pre_remeshed_model` | boolean |  | false | Also save the GLB from before the remesh phase in model_urls.pre_remeshed_glb. Requires should_remesh to be true. |
| `image_enhancement` | boolean |  | true | Optimize the input image(s) before generating. Set to false to keep the exact look of the input image(s) with no style processing. |
| `multi_view_thumbnails` | boolean |  | false | Also render front, right, back, and left preview thumbnails, returned in thumbnail_urls. Adds about 5 seconds to generation. |

### Output

| Field | Type | Description |
|---|---|---|
| `animation_glb` | object (File) \| null | Animated 3D model in GLB format. Only present when enable_animation is true. |
| `animation_fbx` | object (File) \| null | Animated 3D model in FBX format. Only present when enable_animation is true. |
| `model_glb` | object (File) | Generated 3D object in GLB format. Example: `{"content_type":"model/gltf-binary","file_name":"model.glb","file_size":9242744,"url":"https://v3b.fal.media/files/b/zebra/OXF1e1bO3JddPTaugv0eL_model.glb"}` |
| `thumbnail` | object (File) \| null | Preview thumbnail of the generated model Example: `{"content_type":"image/png","file_name":"preview.png","file_size":54279,"url":"https://v3b.fal.media/files/b/penguin/rfnS6ClmeEWgDXp_oD5tN_preview.png"}` |
| `model_urls` | object (ModelUrlsV75) | URLs for different 3D model formats |
| `model_urls.glb` | object (File) \| null | GLB format 3D model |
| `model_urls.fbx` | object (File) \| null | FBX format 3D model |
| `model_urls.obj` | object (File) \| null | OBJ format 3D model |
| `model_urls.usdz` | object (File) \| null | USDZ format 3D model |
| `model_urls.blend` | object (File) \| null | Blender format 3D model |
| `model_urls.stl` | object (File) \| null | STL format 3D model |
| `model_urls.3mf` | object (File) \| null | 3MF format 3D model. Present only when target_formats includes '3mf'. |
| `model_urls.pre_remeshed_glb` | object (File) \| null | Pre-remesh GLB model. Present only when both should_remesh and save_pre_remeshed_model are true. |
| `texture_urls` | object (TextureFiles)[] | Array of texture file objects, matching Meshy API structure Example: `[{"base_color":{"content_type":"image/png","file_name":"texture_0.png","file_size":4328755,"url":"https://v3b.fal.media/files/b/tiger/NkgxcEom_42V4_8UUXiRR_texture_0.png"}}]` |
| `texture_urls[].base_color` | object (File) | Base color texture |
| `texture_urls[].metallic` | object (File) \| null | Metallic texture (PBR) |
| `texture_urls[].normal` | object (File) \| null | Normal texture (PBR) |
| `texture_urls[].roughness` | object (File) \| null | Roughness texture (PBR) |
| `seed` | integer \| null | The seed used for generation (if available) Example: `2009275957` |
| `rigged_character_glb` | object (File) \| null | Rigged character in GLB format. Only present when enable_rigging is true. |
| `rigged_character_fbx` | object (File) \| null | Rigged character in FBX format. Only present when enable_rigging is true. |
| `basic_animations` | object (BasicAnimations) \| null | Basic walking and running animations. Only present when enable_rigging is true. |
| `basic_animations.walking_glb` | object (File) \| null | Walking animation in GLB format |
| `basic_animations.walking_fbx` | object (File) \| null | Walking animation in FBX format |
| `basic_animations.walking_armature_glb` | object (File) \| null | Walking armature only in GLB format |
| `basic_animations.running_glb` | object (File) \| null | Running animation in GLB format |
| `basic_animations.running_fbx` | object (File) \| null | Running animation in FBX format |
| `basic_animations.running_armature_glb` | object (File) \| null | Running armature only in GLB format |
| `rig_task_id` | string \| null | Rigging task ID. Only present when enable_rigging is true. |
| `alpha_thumbnail` | object (File) \| null | Preview thumbnail with a transparent background (RGBA). Only present when alpha_thumbnail is true. |
| `thumbnail_urls` | object (MultiViewThumbnails) \| null | Four-view preview thumbnails (front, right, back, left). Only present when multi_view_thumbnails is true. |
| `thumbnail_urls.front` | object (File) \| null | Front view preview (0 degrees). |
| `thumbnail_urls.right` | object (File) \| null | Right view preview (90 degrees). |
| `thumbnail_urls.back` | object (File) \| null | Back view preview (180 degrees). |
| `thumbnail_urls.left` | object (File) \| null | Left view preview (270 degrees). |
| `low_poly` | object (LowPolyModel) \| null | Low-poly model. Only present when add_low_poly is true and Meshy made it. |
| `low_poly.model_glb` | object (File) | Low-poly model in GLB format. |
| `low_poly.model_urls` | object (ModelUrls) | Low-poly model in each requested format. |
| `low_poly.model_urls.glb` | object (File) \| null | GLB format 3D model |
| `low_poly.model_urls.fbx` | object (File) \| null | FBX format 3D model |
| `low_poly.model_urls.obj` | object (File) \| null | OBJ format 3D model |
| `low_poly.model_urls.usdz` | object (File) \| null | USDZ format 3D model |
| `low_poly.model_urls.blend` | object (File) \| null | Blender format 3D model |
| `low_poly.model_urls.stl` | object (File) \| null | STL format 3D model |
| `low_poly.thumbnail` | object (File) \| null | Untextured preview of the low-poly model. |
| `low_poly.task_id` | string | Meshy low-poly task ID. |

Full JSON Schema: `schemas/meshy__v7.5__image-to-3d.json` (input and output, exactly as fal publishes them).

## `meshy/v7.5/multi-image-to-3d`

**Meshy 7.5 Multi Image to 3D** · image-to-3d — Meshy 7.5 generates detailed 3D models from multiple reference images, combining different viewpoints to reconstruct object geometry and surface details.

**Price** (fal's model page): A base model without textures costs $0.80. Adding 2K or 4K textures brings the total to $1.20, or $1.40 with 8K textures. Optional Ultra geometry adds $0.20, low-poly generation adds $0.40, auto-rigging adds $0.20, and animation adds $0.12 per action. A model with 2K textures, low-poly generation, auto-rigging, and one animation costs $1.92.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" submit meshy/v7.5/multi-image-to-3d --input '{"image_urls":["https://example.com/front.png","https://example.com/back.png"]}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `image_urls` | string[] | **yes** |  | 1 to 4 images for 3D model creation. All images should depict the same object from different angles. Supports .jpg, .jpeg, .png formats, and AVIF/HEIF which will be automatically converted. If more than 4 images are provided, only the first 4 will be used. Example: `["https://v3b.fal.media/files/b/kangaroo/cPyD3-por0XI7jDa9F9vP_image%20(3).png","https://v3b.fal.media/files/b/elephant/9sd5JWAOJBcR7G3NMjPVs_image%20(2).png","https://v3b.fal.media/files/b/tiger/TP4sTzPATX_w1Tn4m6kYM_image%20(1).png"]` |
| `topology` | "quad" \| "triangle" |  | "triangle" | Specify the topology of the generated model. Quad for smooth surfaces, Triangle for detailed geometry. |
| `target_polycount` | integer |  | 30000 | Target number of polygons in the generated model (min 100, max 300000) |
| `symmetry_mode` | "off" \| "auto" \| "on" |  | "auto" | Controls symmetry behavior during model generation. |
| `should_remesh` | boolean |  | false | Whether to enable the remesh phase. Defaults to false on Meshy 7.5 to preserve full high-poly mesh detail. |
| `should_texture` | boolean |  | true | Whether to generate textures. |
| `texture_model` | "meshy-7" \| "meshy-n1" \| null |  |  | Model that textures the generated mesh from several views, in the same task. Leave unset to use the endpoint model's default texture model. Ignored when should_texture is false. meshy-n1 makes a 2K base color texture from reference images only: it rejects texture_prompt, enable_pbr, and quad topology with remeshing. With meshy-n1, Meshy textures from texture_image_urls or texture_image_url, or from the input images when neither is set. |
| `enable_pbr` | boolean |  | false | Generate PBR Maps (metallic, roughness, normal) in addition to base color. Requires should_texture to be true. |
| `is_a_t_pose` | boolean |  | false | Deprecated: use pose_mode instead. When true, generates a T-pose model. |
| `pose_mode` | "a-pose" \| "t-pose" \| "" |  | "" | Pose mode for the generated model. 'a-pose' generates an A-pose, 't-pose' generates a T-pose, empty string for no specific pose. |
| `texture_prompt` | string \| null |  |  | Text prompt to guide the texturing process. Maximum 800 characters. Requires should_texture to be true. (max length 800) |
| `texture_image_url` | string \| null |  |  | 2D image to guide the texturing process. Requires should_texture to be true. |
| `texture_image_urls` | string[] \| null |  |  | 1 to 4 views of the object that guide only the texture (the first is the front view); independent of image_urls. Requires the Meshy 7 or Meshy N1 texture model (the v7/v7.1/v7.5 endpoints, or texture_model meshy-7 or meshy-n1). Cannot be combined with texture_image_url, texture_prompt, or should_texture false. (min items 1, max items 4) |
| `enable_rigging` | boolean |  | false | Automatically rig the generated model as a humanoid character. Includes basic walking and running animations. Best results with humanoid characters that have clearly defined limbs. |
| `rigging_height_meters` | number |  | 1.7 | Approximate height of the character in meters. Only used when enable_rigging is true. (> 0) |
| `skeleton_template` | "mixamo" \| "ue5_mannequin" \| "unity_humanoid" \| "maya_human_ik" \| "blender_rigify_basic_human" \| "max_biped" \| "cc5_hd_neutral_base" \| "daz_genesis9" \| "meshyrig" \| null |  |  | Skeleton template for the rig. Animations made from the rig use the same skeleton. Leave unset for Meshy's default skeleton (meshyrig). Some models can only be rigged on meshyrig without fingers; those requests fail with a 422. Only used when enable_rigging is true. |
| `include_fingers` | boolean |  | false | Rig the character's fingers. Works with any skeleton template. Only used when enable_rigging is true. |
| `enable_animation` | boolean |  | false | Apply an animation preset to the rigged model. Requires enable_rigging to be true. |
| `animation_action_id` | integer |  | 92 | Animation preset ID from Meshy's library. Only used when enable_animation is true; in that case it must be in [0, 696] (``0`` is the "Idle" preset) and is otherwise rejected with a 422. See https://docs.meshy.ai/en/api/animation-library for available action IDs. Example: `92` |
| `enable_safety_checker` | boolean |  | true | If set to true, input data will be checked for safety before processing. |
| `add_low_poly` | boolean |  | false | Also generate a low-poly model with UVs and a normal map, but no color textures. Adds cost; not billed if Meshy cannot produce it. |
| `low_poly_detail` | "high" \| "low" \| null |  |  | Low-poly detail. 'low' (Meshy's default) keeps fewer faces; 'high' stays closer to the original. Requires add_low_poly. |
| `low_poly_target_formats` | "glb" \| "fbx" \| "usdz"[] \| null |  |  | Low-poly file formats. GLB is always included; FBX and USDZ can delay completion by a minute or more. Requires add_low_poly. (max items 3) |
| `geometry_resolution` | "standard" \| "2k" \| "4k" \| null |  |  | Geometry resolution: 'standard', '2k' (Ultra 2048^3), or '4k' (Ultra 4096^3). Both '2k' and '4k' add 0.25 units (+5 Meshy credits). |
| `texture_resolution` | "2k" \| "4k" \| "8k" |  | "2k" | Base color texture resolution: '2k' (2048x2048), '4k' (4096x4096), or '8k' (8192x8192). '4k' and '8k' require the Meshy 7 texture model (default on v7.5); '8k' adds 0.25 units (+5 Meshy credits). Ignored when untextured. |
| `target_formats` | "glb" \| "obj" \| "fbx" \| "stl" \| "usdz" \| "3mf"[] \| null |  |  | 3D file formats to generate for the main model. Omit to generate every default format (glb, obj, fbx, stl, usdz). '3mf' is generated only when listed. (min items 1, max items 6) |
| `decimation_mode` | 1 \| 2 \| 3 \| 4 \| null |  |  | Adaptive face count level when should_remesh is true: 1 (ultra), 2 (high), 3 (medium), or 4 (low). Overrides target_polycount when set. |
| `auto_size` | boolean |  | false | Estimate the object's real-world height with AI vision and resize the main model to it. Does not affect the low-poly model. |
| `origin_at` | "bottom" \| "center" \| null |  |  | Where to place the model's origin when auto_size is true: 'bottom' or 'center'. Requires auto_size to be true. |
| `alpha_thumbnail` | boolean |  | false | Also render a preview image with a transparent background (RGBA), returned in alpha_thumbnail. |
| `thumbnail_resolution` | 512 \| 1024 |  | 512 | Width and height in pixels of generated preview images (512 or 1024). |
| `save_pre_remeshed_model` | boolean |  | false | Also save the GLB from before the remesh phase in model_urls.pre_remeshed_glb. Requires should_remesh to be true. |
| `image_enhancement` | boolean |  | true | Optimize the input image(s) before generating. Set to false to keep the exact look of the input image(s) with no style processing. |
| `multi_view_thumbnails` | boolean |  | false | Also render front, right, back, and left preview thumbnails, returned in thumbnail_urls. Adds about 5 seconds to generation. |

### Output

| Field | Type | Description |
|---|---|---|
| `animation_glb` | object (File) \| null | Animated 3D model in GLB format. Only present when enable_animation is true. |
| `animation_fbx` | object (File) \| null | Animated 3D model in FBX format. Only present when enable_animation is true. |
| `model_glb` | object (File) | Generated 3D object in GLB format. Example: `{"content_type":"model/gltf-binary","file_name":"model.glb","file_size":7875308,"url":"https://v3b.fal.media/files/b/tiger/62QMEQqZ3pjUds4DfuVtX_model.glb"}` |
| `thumbnail` | object (File) \| null | Preview thumbnail of the generated model Example: `{"content_type":"image/png","file_name":"preview.png","file_size":70958,"url":"https://v3b.fal.media/files/b/koala/2NI_hEd7jXzS5rLQhnRga_preview.png"}` |
| `model_urls` | object (ModelUrlsV75) | URLs for different 3D model formats |
| `model_urls.glb` | object (File) \| null | GLB format 3D model |
| `model_urls.fbx` | object (File) \| null | FBX format 3D model |
| `model_urls.obj` | object (File) \| null | OBJ format 3D model |
| `model_urls.usdz` | object (File) \| null | USDZ format 3D model |
| `model_urls.blend` | object (File) \| null | Blender format 3D model |
| `model_urls.stl` | object (File) \| null | STL format 3D model |
| `model_urls.3mf` | object (File) \| null | 3MF format 3D model. Present only when target_formats includes '3mf'. |
| `model_urls.pre_remeshed_glb` | object (File) \| null | Pre-remesh GLB model. Present only when both should_remesh and save_pre_remeshed_model are true. |
| `texture_urls` | object (TextureFiles)[] | Array of texture file objects Example: `[{"base_color":{"content_type":"image/png","file_name":"texture_0.png","file_size":4464364,"url":"https://v3b.fal.media/files/b/panda/OVrRor7IgeNK9w2i5-NDf_texture_0.png"}}]` |
| `texture_urls[].base_color` | object (File) | Base color texture |
| `texture_urls[].metallic` | object (File) \| null | Metallic texture (PBR) |
| `texture_urls[].normal` | object (File) \| null | Normal texture (PBR) |
| `texture_urls[].roughness` | object (File) \| null | Roughness texture (PBR) |
| `seed` | integer \| null | The seed used for generation (if available) Example: `783032043` |
| `rigged_character_glb` | object (File) \| null | Rigged character in GLB format. Only present when enable_rigging is true. |
| `rigged_character_fbx` | object (File) \| null | Rigged character in FBX format. Only present when enable_rigging is true. |
| `basic_animations` | object (BasicAnimations) \| null | Basic walking and running animations. Only present when enable_rigging is true. |
| `basic_animations.walking_glb` | object (File) \| null | Walking animation in GLB format |
| `basic_animations.walking_fbx` | object (File) \| null | Walking animation in FBX format |
| `basic_animations.walking_armature_glb` | object (File) \| null | Walking armature only in GLB format |
| `basic_animations.running_glb` | object (File) \| null | Running animation in GLB format |
| `basic_animations.running_fbx` | object (File) \| null | Running animation in FBX format |
| `basic_animations.running_armature_glb` | object (File) \| null | Running armature only in GLB format |
| `rig_task_id` | string \| null | Rigging task ID. Only present when enable_rigging is true. |
| `alpha_thumbnail` | object (File) \| null | Preview thumbnail with a transparent background (RGBA). Only present when alpha_thumbnail is true. |
| `thumbnail_urls` | object (MultiViewThumbnails) \| null | Four-view preview thumbnails (front, right, back, left). Only present when multi_view_thumbnails is true. |
| `thumbnail_urls.front` | object (File) \| null | Front view preview (0 degrees). |
| `thumbnail_urls.right` | object (File) \| null | Right view preview (90 degrees). |
| `thumbnail_urls.back` | object (File) \| null | Back view preview (180 degrees). |
| `thumbnail_urls.left` | object (File) \| null | Left view preview (270 degrees). |
| `low_poly` | object (LowPolyModel) \| null | Low-poly model. Only present when add_low_poly is true and Meshy made it. |
| `low_poly.model_glb` | object (File) | Low-poly model in GLB format. |
| `low_poly.model_urls` | object (ModelUrls) | Low-poly model in each requested format. |
| `low_poly.model_urls.glb` | object (File) \| null | GLB format 3D model |
| `low_poly.model_urls.fbx` | object (File) \| null | FBX format 3D model |
| `low_poly.model_urls.obj` | object (File) \| null | OBJ format 3D model |
| `low_poly.model_urls.usdz` | object (File) \| null | USDZ format 3D model |
| `low_poly.model_urls.blend` | object (File) \| null | Blender format 3D model |
| `low_poly.model_urls.stl` | object (File) \| null | STL format 3D model |
| `low_poly.thumbnail` | object (File) \| null | Untextured preview of the low-poly model. |
| `low_poly.task_id` | string | Meshy low-poly task ID. |

Full JSON Schema: `schemas/meshy__v7.5__multi-image-to-3d.json` (input and output, exactly as fal publishes them).

