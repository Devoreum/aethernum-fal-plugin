---
name: meshy-7-1
description: "Make 3D models (GLB/FBX/OBJ/USDZ) with Meshy 7.1 on fal.ai: text to 3D (meshy/v7.1/text-to-3d), image to 3D (meshy/v7.1/image-to-3d) and multi-image to 3D (meshy/v7.1/multi-image-to-3d), with optional textures/PBR, topology and polycount control, and built-in humanoid rigging and animation. Use when the user asks for a 3D model, mesh or character from text or images (Meshy 7.1 is the default 3D model). Holds the full input/output schema of all three endpoints."
---

# Meshy 7.1 — text to 3D, image to 3D, multi-image to 3D (with built-in rigging)

Generated from fal's own API (`tools/build-skills.mjs`) — field lists and `schemas/*.json` are fal's schemas as fal publishes them.

## When to use which endpoint

- This is the default 3D model. Use Meshy 7.5 (`meshy-7-5` skill) only when the user asks for it.
- From a text prompt: `meshy/v7.1/text-to-3d`.
- From one image: `meshy/v7.1/image-to-3d`.
- From 1–4 views of the same object: `meshy/v7.1/multi-image-to-3d`.
- A humanoid character can be rigged (and animated) in the same call with the rigging fields below; to rig or animate an existing model, use the `meshy-rigging` skill.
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

## `meshy/v7.1/text-to-3d`

**Meshy 7.1 Text to 3D** · text-to-3d — Meshy 7.1 is the latest standard model from Meshy. It generates 3D models from text prompts, with untextured preview and textured full modes.

**Price** (fal's model page): A base model without textures costs **$0.80**. Adding textures brings the total to **$1.20**. Optional auto-rigging adds **$0.20**, and animation adds **$0.12** per call. A textured model with auto-rigging and animation costs **$1.52**.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" submit meshy/v7.1/text-to-3d --input '{"prompt":"A stylized wooden treasure chest with iron bands"}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `prompt` | string | **yes** |  | Describe what kind of object the 3D model is. Maximum 600 characters. (max length 600) Example: `"A rustic, antique wooden treasure chest with a curved, domed lid, constructed from weathered, dark brown planks exhibiting prominent wood grain and subtle distress. It's heavily reinforced with broad, dark grey, oxidized metal bands secured by numerous circular rivets. Ornate, dark iron decorative elements featuring swirling foliate patterns and dragon motifs adorn the corners and lid. A prominent, circular, intricately carved metal lock plate with a central keyhole dominates the front, flanked by two large, dark metallic pull rings."` |
| `mode` | "preview" \| "full" |  | "full" | Generation mode. 'preview' returns untextured geometry only, 'full' returns textured model (preview + refine). |
| `seed` | integer \| null |  |  | Seed for reproducible results. Same prompt and seed usually generate the same result. |
| `model_type` | "standard" |  | "standard" | Type of 3D mesh generation. Only 'standard' is supported; Smart Topology has its own endpoints (/t2.5 and /t2). |
| `topology` | "quad" \| "triangle" |  | "triangle" | Specify the topology of the generated model. Quad for smooth surfaces, Triangle for detailed geometry. |
| `target_polycount` | integer |  | 30000 | Target number of polygons in the generated model. (min 100, max 300000) |
| `should_remesh` | boolean |  | true | Whether to enable the remesh phase. When false, returns unprocessed triangular mesh. |
| `symmetry_mode` | "off" \| "auto" \| "on" |  | "auto" | Controls symmetry behavior during model generation. |
| `enable_pbr` | boolean |  | false | Generate PBR Maps (metallic, roughness, normal) in addition to base color. |
| `is_a_t_pose` | boolean |  | false | Deprecated: use pose_mode instead. When true, generates a T-pose model. |
| `pose_mode` | "a-pose" \| "t-pose" \| "" |  | "" | Pose mode for the generated model. 'a-pose' generates an A-pose, 't-pose' generates a T-pose, empty string for no specific pose. |
| `enable_prompt_expansion` | boolean |  | false | Whether to enable prompt expansion. This will use a large language model to expand the prompt with additional details while maintaining the original meaning. |
| `texture_prompt` | string \| null |  |  | Additional text prompt to guide the texturing process (only used in 'full' mode). Maximum 800 characters. Cannot be combined with texture_image_url. (max length 800) |
| `texture_image_url` | string \| null |  |  | 2D image to guide the texturing process (only used in 'full' mode). Cannot be combined with texture_prompt. |
| `texture_model` | "meshy-n1" \| null |  |  | Model for the texturing (refine) step, only used in 'full' mode. Leave unset to texture with the endpoint's model. meshy-n1 makes a 2K base color texture from a reference image only: it rejects texture_prompt, enable_pbr, and quad topology with remeshing, and needs texture_image_url unless the endpoint is v7.1 (whose preview stores a reference image). |
| `enable_rigging` | boolean |  | false | Automatically rig the generated model as a humanoid character. Includes basic walking and running animations. Best results with humanoid characters that have clearly defined limbs. |
| `rigging_height_meters` | number |  | 1.7 | Approximate height of the character in meters. Only used when enable_rigging is true. (> 0) |
| `skeleton_template` | "mixamo" \| "ue5_mannequin" \| "unity_humanoid" \| "maya_human_ik" \| "blender_rigify_basic_human" \| "max_biped" \| "cc5_hd_neutral_base" \| "daz_genesis9" \| "meshyrig" \| null |  |  | Skeleton template for the rig. Animations made from the rig use the same skeleton. Leave unset for Meshy's default skeleton (meshyrig). Some models can only be rigged on meshyrig without fingers; those requests fail with a 422. Only used when enable_rigging is true. |
| `include_fingers` | boolean |  | false | Rig the character's fingers. Works with any skeleton template. Only used when enable_rigging is true. |
| `enable_animation` | boolean |  | false | Apply an animation preset to the rigged model. Requires enable_rigging to be true. |
| `animation_action_id` | integer |  | 92 | Animation preset ID from Meshy's library. Only used when enable_animation is true; in that case it must be in [0, 696] (``0`` is the "Idle" preset) and is otherwise rejected with a 422. See https://docs.meshy.ai/en/api/animation-library for available action IDs. Example: `92` |
| `enable_safety_checker` | boolean |  | true | If set to true, input data will be checked for safety before processing. |
| `geometry_resolution` | "standard" \| "2k" \| "4k" \| null |  |  | Geometry resolution. 4k is only available with Meshy-7.1. |
| `ultra_mode` | boolean |  | false | Deprecated: use geometry_resolution='2k'. If both fields are provided, geometry_resolution takes precedence. |

### Output

| Field | Type | Description |
|---|---|---|
| `animation_glb` | object (File) \| null | Animated 3D model in GLB format. Only present when enable_animation is true. |
| `animation_fbx` | object (File) \| null | Animated 3D model in FBX format. Only present when enable_animation is true. |
| `model_glb` | object (File) | Generated 3D object in GLB format. Example: `{"content_type":"model/gltf-binary","file_name":"model.glb","file_size":9314028,"url":"https://v3b.fal.media/files/b/penguin/DId89qXLu6BXu09RFAwAV_model.glb"}` |
| `thumbnail` | object (File) \| null | Preview thumbnail of the generated model Example: `{"content_type":"image/png","file_name":"preview.png","file_size":173792,"url":"https://v3b.fal.media/files/b/koala/6LJISu4ilkZXcdOETwl_d_preview.png"}` |
| `model_urls` | object (ModelUrls) | URLs for different 3D model formats Example: `{"fbx":{"content_type":"application/octet-stream","file_name":"model.fbx","file_size":5444380,"url":"https://v3b.fal.media/files/b/kangaroo/7nUUw5dHN9a0DKlOpAKbP_model.fbx"},"glb":{"content_type":"model/gltf-binary","file_name":"model.glb","file_size":9314028,"url":"https://v3b.fal.media/files/b/penguin/DId89qXLu6BXu09RFAwAV_model.glb"},"obj":{"content_type":"model/obj","file_name":"model.obj","file_size":2755145,"url":"https://v3b.fal.media/files/b/monkey/cCNMHqUbKSNtDN1iGmiYm_model.obj"},"usdz":{"content_type":"model/vnd.usdz+zip","file_name":"model.usdz","file_size":9834246,"url":"https://v3b.fal.media/files/b/panda/XcC-mIJywUvH7coyrzENU_model.usdz"}}` |
| `model_urls.glb` | object (File) \| null | GLB format 3D model |
| `model_urls.fbx` | object (File) \| null | FBX format 3D model |
| `model_urls.obj` | object (File) \| null | OBJ format 3D model |
| `model_urls.usdz` | object (File) \| null | USDZ format 3D model |
| `model_urls.blend` | object (File) \| null | Blender format 3D model |
| `model_urls.stl` | object (File) \| null | STL format 3D model |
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

Full JSON Schema: `schemas/meshy__v7.1__text-to-3d.json` (input and output, exactly as fal publishes them).

## `meshy/v7.1/image-to-3d`

**Meshy 7.1 Image to 3D** · image-to-3d — Meshy 7.1 is the latest standard model from Meshy. It generates 3D models from a single image, with optional textures and PBR maps.

**Price** (fal's model page): A base model without textures costs **$0.80**. Adding textures brings the total to **$1.20**. Optional auto-rigging adds **$0.20**, and animation adds **$0.12** per call. A textured model with auto-rigging and animation costs **$1.52**.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" submit meshy/v7.1/image-to-3d --input '{"image_url":"https://example.com/character.png"}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `image_url` | string | **yes** |  | Image URL or base64 data URI for 3D model creation. Supports .jpg, .jpeg, and .png formats. Also supports AVIF and HEIF formats which will be automatically converted. Example: `"https://v3b.fal.media/files/b/zebra/3osHJDI8IZ2wl6sGtEUeB_image.png"` |
| `model_type` | "standard" |  | "standard" | Type of 3D mesh generation. Only 'standard' is supported; Smart Topology has its own endpoints (/t2.5 and /t2). |
| `topology` | "quad" \| "triangle" |  | "triangle" | Specify the topology of the generated model. Quad for smooth surfaces, Triangle for detailed geometry. |
| `target_polycount` | integer |  | 30000 | Target number of polygons in the generated model. (min 100, max 300000) |
| `symmetry_mode` | "off" \| "auto" \| "on" |  | "auto" | Controls symmetry behavior during model generation. Off disables symmetry, Auto determines it automatically, On enforces symmetry. |
| `should_remesh` | boolean |  | true | Whether to enable the remesh phase |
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
| `geometry_resolution` | "standard" \| "2k" \| "4k" \| null |  |  | Geometry resolution. 4k is only available with Meshy-7.1. |
| `ultra_mode` | boolean |  | false | Deprecated: use geometry_resolution='2k'. If both fields are provided, geometry_resolution takes precedence. |

### Output

| Field | Type | Description |
|---|---|---|
| `animation_glb` | object (File) \| null | Animated 3D model in GLB format. Only present when enable_animation is true. |
| `animation_fbx` | object (File) \| null | Animated 3D model in FBX format. Only present when enable_animation is true. |
| `model_glb` | object (File) | Generated 3D object in GLB format. Example: `{"content_type":"model/gltf-binary","file_name":"model.glb","file_size":9242744,"url":"https://v3b.fal.media/files/b/zebra/OXF1e1bO3JddPTaugv0eL_model.glb"}` |
| `thumbnail` | object (File) \| null | Preview thumbnail of the generated model Example: `{"content_type":"image/png","file_name":"preview.png","file_size":54279,"url":"https://v3b.fal.media/files/b/penguin/rfnS6ClmeEWgDXp_oD5tN_preview.png"}` |
| `model_urls` | object (ModelUrls) | URLs for different 3D model formats Example: `{"fbx":{"content_type":"application/octet-stream","file_name":"model.fbx","file_size":5427052,"url":"https://v3b.fal.media/files/b/kangaroo/4Q2qdpTvfLVdzAKH1-72v_model.fbx"},"glb":{"content_type":"model/gltf-binary","file_name":"model.glb","file_size":9242744,"url":"https://v3b.fal.media/files/b/zebra/OXF1e1bO3JddPTaugv0eL_model.glb"},"obj":{"content_type":"model/obj","file_name":"model.obj","file_size":2744413,"url":"https://v3b.fal.media/files/b/koala/_Vg0d084-hd3EdpIJDf7U_model.obj"},"usdz":{"content_type":"model/vnd.usdz+zip","file_name":"model.usdz","file_size":9991969,"url":"https://v3b.fal.media/files/b/lion/RgJG9EBQ_GAHMVWV3wCis_model.usdz"}}` |
| `model_urls.glb` | object (File) \| null | GLB format 3D model |
| `model_urls.fbx` | object (File) \| null | FBX format 3D model |
| `model_urls.obj` | object (File) \| null | OBJ format 3D model |
| `model_urls.usdz` | object (File) \| null | USDZ format 3D model |
| `model_urls.blend` | object (File) \| null | Blender format 3D model |
| `model_urls.stl` | object (File) \| null | STL format 3D model |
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

Full JSON Schema: `schemas/meshy__v7.1__image-to-3d.json` (input and output, exactly as fal publishes them).

## `meshy/v7.1/multi-image-to-3d`

**Meshy 7.1 Multi Image to 3D** · image-to-3d — Meshy 7.1 is the latest standard model from Meshy. It generates 3D models from one to four views of the same object, with optional textures and PBR maps.

**Price** (fal's model page): A base model without textures costs **$0.80**. Adding textures brings the total to **$1.20**. Optional auto-rigging adds **$0.20**, and animation adds **$0.12** per call. A textured model with auto-rigging and animation costs **$1.52**.

Example:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/fal.mjs" submit meshy/v7.1/multi-image-to-3d --input '{"image_urls":["https://example.com/front.png","https://example.com/side.png"]}'
```

### Input

| Field | Type | Required | Default | Description |
|---|---|---|---|---|
| `image_urls` | string[] | **yes** |  | 1 to 4 images for 3D model creation. All images should depict the same object from different angles. Supports .jpg, .jpeg, .png formats, and AVIF/HEIF which will be automatically converted. If more than 4 images are provided, only the first 4 will be used. Example: `["https://v3b.fal.media/files/b/kangaroo/cPyD3-por0XI7jDa9F9vP_image%20(3).png","https://v3b.fal.media/files/b/elephant/9sd5JWAOJBcR7G3NMjPVs_image%20(2).png","https://v3b.fal.media/files/b/tiger/TP4sTzPATX_w1Tn4m6kYM_image%20(1).png"]` |
| `topology` | "quad" \| "triangle" |  | "triangle" | Specify the topology of the generated model. Quad for smooth surfaces, Triangle for detailed geometry. |
| `target_polycount` | integer |  | 30000 | Target number of polygons in the generated model (min 100, max 300000) |
| `symmetry_mode` | "off" \| "auto" \| "on" |  | "auto" | Controls symmetry behavior during model generation. |
| `should_remesh` | boolean |  | true | Whether to enable the remesh phase. When false, returns triangular mesh ignoring topology and target_polycount. |
| `should_texture` | boolean |  | true | Whether to generate textures. |
| `texture_model` | "meshy-7" \| "meshy-n1" \| null |  |  | Model that textures the generated mesh from several views, in the same task. Leave unset to use the endpoint model's default texture model. Ignored when should_texture is false. meshy-n1 makes a 2K base color texture from reference images only: it rejects texture_prompt, enable_pbr, and quad topology with remeshing. With meshy-n1, Meshy textures from texture_image_urls or texture_image_url, or from the input images when neither is set. |
| `enable_pbr` | boolean |  | false | Generate PBR Maps (metallic, roughness, normal) in addition to base color. Requires should_texture to be true. |
| `is_a_t_pose` | boolean |  | false | Deprecated: use pose_mode instead. When true, generates a T-pose model. |
| `pose_mode` | "a-pose" \| "t-pose" \| "" |  | "" | Pose mode for the generated model. 'a-pose' generates an A-pose, 't-pose' generates a T-pose, empty string for no specific pose. |
| `texture_prompt` | string \| null |  |  | Text prompt to guide the texturing process. Maximum 800 characters. Requires should_texture to be true. (max length 800) |
| `texture_image_url` | string \| null |  |  | 2D image to guide the texturing process. Requires should_texture to be true. |
| `texture_image_urls` | string[] \| null |  |  | 1 to 4 views of the object that guide only the texture (the first is the front view); independent of image_urls. Requires the Meshy 7 or Meshy N1 texture model (the v7/v7.1 endpoints, or texture_model meshy-7 or meshy-n1). Cannot be combined with texture_image_url, texture_prompt, or should_texture false. (min items 1, max items 4) |
| `enable_rigging` | boolean |  | false | Automatically rig the generated model as a humanoid character. Includes basic walking and running animations. Best results with humanoid characters that have clearly defined limbs. |
| `rigging_height_meters` | number |  | 1.7 | Approximate height of the character in meters. Only used when enable_rigging is true. (> 0) |
| `skeleton_template` | "mixamo" \| "ue5_mannequin" \| "unity_humanoid" \| "maya_human_ik" \| "blender_rigify_basic_human" \| "max_biped" \| "cc5_hd_neutral_base" \| "daz_genesis9" \| "meshyrig" \| null |  |  | Skeleton template for the rig. Animations made from the rig use the same skeleton. Leave unset for Meshy's default skeleton (meshyrig). Some models can only be rigged on meshyrig without fingers; those requests fail with a 422. Only used when enable_rigging is true. |
| `include_fingers` | boolean |  | false | Rig the character's fingers. Works with any skeleton template. Only used when enable_rigging is true. |
| `enable_animation` | boolean |  | false | Apply an animation preset to the rigged model. Requires enable_rigging to be true. |
| `animation_action_id` | integer |  | 92 | Animation preset ID from Meshy's library. Only used when enable_animation is true; in that case it must be in [0, 696] (``0`` is the "Idle" preset) and is otherwise rejected with a 422. See https://docs.meshy.ai/en/api/animation-library for available action IDs. Example: `92` |
| `enable_safety_checker` | boolean |  | true | If set to true, input data will be checked for safety before processing. |
| `geometry_resolution` | "standard" \| "2k" \| null |  |  | Geometry resolution. Multi-image generation does not support 4k. |

### Output

| Field | Type | Description |
|---|---|---|
| `animation_glb` | object (File) \| null | Animated 3D model in GLB format. Only present when enable_animation is true. |
| `animation_fbx` | object (File) \| null | Animated 3D model in FBX format. Only present when enable_animation is true. |
| `model_glb` | object (File) | Generated 3D object in GLB format. Example: `{"content_type":"model/gltf-binary","file_name":"model.glb","file_size":7875308,"url":"https://v3b.fal.media/files/b/tiger/62QMEQqZ3pjUds4DfuVtX_model.glb"}` |
| `thumbnail` | object (File) \| null | Preview thumbnail of the generated model Example: `{"content_type":"image/png","file_name":"preview.png","file_size":70958,"url":"https://v3b.fal.media/files/b/koala/2NI_hEd7jXzS5rLQhnRga_preview.png"}` |
| `model_urls` | object (ModelUrls) | URLs for different 3D model formats Example: `{"fbx":{"content_type":"application/octet-stream","file_name":"model.fbx","file_size":5574540,"url":"https://v3b.fal.media/files/b/koala/R7vPBgkecVvcnbNpRAy9x_model.fbx"},"glb":{"content_type":"model/gltf-binary","file_name":"model.glb","file_size":7875308,"url":"https://v3b.fal.media/files/b/tiger/62QMEQqZ3pjUds4DfuVtX_model.glb"},"obj":{"content_type":"model/obj","file_name":"model.obj","file_size":2761323,"url":"https://v3b.fal.media/files/b/koala/xmOnmSeePfuROe3pqHpf0_model.obj"},"usdz":{"content_type":"model/vnd.usdz+zip","file_name":"model.usdz","file_size":8631497,"url":"https://v3b.fal.media/files/b/panda/fSGLGmtgzUjhepklN06Zw_model.usdz"}}` |
| `model_urls.glb` | object (File) \| null | GLB format 3D model |
| `model_urls.fbx` | object (File) \| null | FBX format 3D model |
| `model_urls.obj` | object (File) \| null | OBJ format 3D model |
| `model_urls.usdz` | object (File) \| null | USDZ format 3D model |
| `model_urls.blend` | object (File) \| null | Blender format 3D model |
| `model_urls.stl` | object (File) \| null | STL format 3D model |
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

Full JSON Schema: `schemas/meshy__v7.1__multi-image-to-3d.json` (input and output, exactly as fal publishes them).

