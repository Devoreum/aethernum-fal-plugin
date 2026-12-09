// The plugin's catalog: which fal endpoints each skill covers, and the few
// words fal's API doesn't give (when to pick the skill, one example call per
// endpoint). Everything else in a skill — every input and output field, its
// type, default, allowed values and description — is generated from fal's
// own API by tools/build-skills.mjs. Never hand-edit the generated files.
//
// A skill may also name a hand-written guide in tools/guides/ (how to use the
// model's features, gotchas, what fal doesn't offer). It goes into the skill
// as written, except {{cost-table}}, which the build fills in from fal's price.
//
// A skill marked `handwritten: true` (a workflow across endpoints, with its own
// scripts) lives as-is in plugins/fal-media/skills/<name>/: the build leaves it alone.

export const PLUGIN = {
  name: "fal-media",
  version: "1.2.0",
  description:
    "fal.ai image generation (Nano Banana 3, Nano Banana Lite, Seedream 5.0 Lite), game sprites (animated sheets and sprite stacking with Nano Banana 3), and 3D (Meshy 7.1 / 7.5 text and image to 3D, rigging, animation, retexture, relief), with every endpoint's full schema in its skill and one script that runs any of them.",
};

export const MARKETPLACE = {
  name: "devoreum-fal",
  owner: { name: "Devoreum" },
  // The marketplace's own description; other plugins' entries in marketplace.json are kept by the build.
  description: "Devoreum's media-generation plugins for Aethernum team workspaces (fal.ai and devoreum-gen).",
};

/**
 * Nano Banana 3 output image tokens per resolution tier, from Google's model spec
 * (https://docs.cloud.google.com/gemini/platform/models/gemini/nano-banana-3).
 * The build multiplies them by fal's published output image token rate.
 */
export const NB3_IMAGE_TOKENS = { "1K": 1120, "2K": 1680, "4K": 3780, "8K": 11340 };

/**
 * skills[].endpoints[]: { id, example } — `example` is a minimal valid input
 * (checked against fal's schema by the tests).
 * skills[].guide: file name in tools/guides/; skills[].imageTokens: tokens per
 * resolution tier, for the guide's {{cost-table}}.
 */
export const SKILLS = [
  {
    name: "nano-banana-3",
    title: "Nano Banana 3 (Google) — image generation and editing",
    description:
      "Generate or edit images with Google's Nano Banana 3 on fal.ai (google/nano-banana-3, google/nano-banana-3/edit). Use when the user asks for Nano Banana 3, for the highest-quality image generation or editing, exact hex colours or named fonts, text that must read correctly or be translated, transparent backgrounds, masked edits of one object, consistent characters or products from several reference images, or output up to 8K. Holds the full input/output schema of both endpoints, what each call costs, and how to use each feature.",
    when: [
      "Text to image: `google/nano-banana-3`.",
      "Edit or combine existing images (pass them in `image_urls`): `google/nano-banana-3/edit`.",
      "Upscaling, SVG layers, segmentation, layer decomposition, dense perception and frames from video are in the `nano-banana-3-tools` skill.",
      "Game sprites (animated sprite sheets, sprite stacking): the `game-sprites` skill has the tested workflow.",
    ],
    endpoints: [
      { id: "google/nano-banana-3", example: { prompt: "A red fox in a snowy forest at dawn, photorealistic" } },
      { id: "google/nano-banana-3/edit", example: { prompt: "Make the sky a sunset", image_urls: ["https://example.com/photo.png"] } },
    ],
    guide: "nano-banana-3.md",
    imageTokens: NB3_IMAGE_TOKENS,
  },
  {
    name: "nano-banana-3-tools",
    title: "Nano Banana 3 tools — upsample, SVG layering, segment, layer decomposition, dense perception, video to image",
    description:
      "Nano Banana 3 image tools on fal.ai: upsample (upscale), svg-layering (layered editable SVG), segment (object cutouts as transparent PNGs), layer-decomposition, dense-perception and video-to-image. Use when the user wants to upscale an image, get an editable/layered SVG, cut objects out, split an image into layers, run dense perception, or make an image from a video. Holds the full input/output schema of every endpoint, what each call costs, and tips per tool.",
    when: [
      "Upscale: `google/nano-banana-3/upsample`.",
      "Layered, editable SVG with live text: `google/nano-banana-3/svg-layering`.",
      "Cut objects out as transparent PNGs: `google/nano-banana-3/segment`.",
      "Split an image into layers: `google/nano-banana-3/layer-decomposition` (for cutout characters and parallax backgrounds see the `game-sprites` skill).",
      "Dense perception tasks on an image: `google/nano-banana-3/dense-perception` (`task` is required).",
      "An image from a video (or YouTube URL): `google/nano-banana-3/video-to-image`.",
    ],
    endpoints: [
      { id: "google/nano-banana-3/upsample", example: { image_urls: ["https://example.com/photo.png"] } },
      { id: "google/nano-banana-3/svg-layering", example: { prompt: "A flat poster for a coffee shop called Ember" } },
      { id: "google/nano-banana-3/segment", example: { image_url: "https://example.com/photo.png" } },
      { id: "google/nano-banana-3/layer-decomposition", example: { image_url: "https://example.com/photo.png" } },
      { id: "google/nano-banana-3/dense-perception", example: { image_url: "https://example.com/street.png", task: "metric_depth" } },
      { id: "google/nano-banana-3/video-to-image", example: { prompt: "The best frame of the goal, as a poster", video_url: "https://example.com/clip.mp4" } },
    ],
    guide: "nano-banana-3-tools.md",
    imageTokens: NB3_IMAGE_TOKENS,
  },
  {
    name: "game-sprites",
    handwritten: true,
    description: "Game sprites with Nano Banana 3: animated sprite sheets, sprite stacking, layer splitting, and platformer / top-down / isometric tilesets and walks.",
    endpoints: [],
  },
  {
    name: "nano-banana-lite",
    title: "Nano Banana Lite (Gemini 3.1 Flash Lite Image) — fast image generation and editing",
    description:
      "Generate or edit images with Nano Banana Lite (Gemini 3.1 Flash Lite Image, \"Nano Banana Flash Lite\") on fal.ai (google/nano-banana-lite, google/nano-banana-lite/edit). Use when the user asks for Nano Banana Lite / Flash Lite, or wants fast, cheap images or quick edits. Holds the full input/output schema of both endpoints.",
    when: [
      "Text to image: `google/nano-banana-lite`.",
      "Edit or combine existing images (pass them in `image_urls`): `google/nano-banana-lite/edit`.",
    ],
    endpoints: [
      { id: "google/nano-banana-lite", example: { prompt: "A minimalist logo of a paper plane" } },
      { id: "google/nano-banana-lite/edit", example: { prompt: "Remove the background people", image_urls: ["https://example.com/photo.png"] } },
    ],
  },
  {
    name: "seedream-5-lite",
    title: "Seedream 5.0 Lite (ByteDance) — image generation and editing",
    description:
      "Generate or edit images with ByteDance Seedream 5.0 Lite on fal.ai (bytedance/seedream/v5/lite/text-to-image, bytedance/seedream/v5/lite/edit). Use when the user asks for Seedream / Seedream 5.0 Lite, or wants several images per prompt or edits that combine up to 10 input images. Holds the full input/output schema of both endpoints.",
    when: [
      "Text to image: `bytedance/seedream/v5/lite/text-to-image`.",
      "Edit or combine images (`image_urls`, referred to in the prompt as Figure 1, Figure 2…): `bytedance/seedream/v5/lite/edit`.",
    ],
    endpoints: [
      { id: "bytedance/seedream/v5/lite/text-to-image", example: { prompt: "Isometric cozy bedroom, soft light" } },
      { id: "bytedance/seedream/v5/lite/edit", example: { prompt: "Put the product from Figure 1 on the table in Figure 2", image_urls: ["https://example.com/product.png", "https://example.com/table.png"] } },
    ],
  },
  {
    name: "meshy-7-1",
    title: "Meshy 7.1 — text to 3D, image to 3D, multi-image to 3D (with built-in rigging)",
    description:
      "Make 3D models (GLB/FBX/OBJ/USDZ) with Meshy 7.1 on fal.ai: text to 3D (meshy/v7.1/text-to-3d), image to 3D (meshy/v7.1/image-to-3d) and multi-image to 3D (meshy/v7.1/multi-image-to-3d), with optional textures/PBR, topology and polycount control, and built-in humanoid rigging and animation. Use when the user asks for a 3D model, mesh or character from text or images (Meshy 7.1 is the default 3D model). Holds the full input/output schema of all three endpoints.",
    when: [
      "This is the default 3D model. Use Meshy 7.5 (`meshy-7-5` skill) only when the user asks for it.",
      "From a text prompt: `meshy/v7.1/text-to-3d`.",
      "From one image: `meshy/v7.1/image-to-3d`.",
      "From 1–4 views of the same object: `meshy/v7.1/multi-image-to-3d`.",
      "A humanoid character can be rigged (and animated) in the same call with the rigging fields below; to rig or animate an existing model, use the `meshy-rigging` skill.",
      "3D jobs take minutes: use `submit` + `result` (see How to run) rather than one long `run`.",
    ],
    endpoints: [
      { id: "meshy/v7.1/text-to-3d", example: { prompt: "A stylized wooden treasure chest with iron bands" } },
      { id: "meshy/v7.1/image-to-3d", example: { image_url: "https://example.com/character.png" } },
      { id: "meshy/v7.1/multi-image-to-3d", example: { image_urls: ["https://example.com/front.png", "https://example.com/side.png"] } },
    ],
  },
  {
    name: "meshy-7-5",
    title: "Meshy 7.5 — text to 3D, image to 3D, multi-image to 3D (with built-in rigging)",
    description:
      "Make 3D models with Meshy 7.5 on fal.ai: text to 3D (meshy/v7.5/text-to-3d), image to 3D (meshy/v7.5/image-to-3d) and multi-image to 3D (meshy/v7.5/multi-image-to-3d), with built-in rigging and animation. Use only when the user asks for Meshy 7.5 (Meshy 7.1 in the meshy-7-1 skill is the default). Holds the full input/output schema of all three endpoints.",
    when: [
      "Only when the user asks for Meshy 7.5; otherwise use the `meshy-7-1` skill.",
      "From a text prompt: `meshy/v7.5/text-to-3d`.",
      "From one image: `meshy/v7.5/image-to-3d`.",
      "From 1–4 views of the same object: `meshy/v7.5/multi-image-to-3d`.",
      "3D jobs take minutes: use `submit` + `result` (see How to run) rather than one long `run`.",
    ],
    endpoints: [
      { id: "meshy/v7.5/text-to-3d", example: { prompt: "A low-poly fantasy sword" } },
      { id: "meshy/v7.5/image-to-3d", example: { image_url: "https://example.com/character.png" } },
      { id: "meshy/v7.5/multi-image-to-3d", example: { image_urls: ["https://example.com/front.png", "https://example.com/back.png"] } },
    ],
  },
  {
    name: "meshy-rigging",
    title: "Meshy rigging and animation — rig a humanoid GLB, add animation clips",
    description:
      "Rig and animate existing humanoid 3D models with Meshy on fal.ai: meshy/rigging (auto-rig a GLB, returns rigged GLB/FBX plus walking/running clips, optional one animation) and meshy/rigging/multi-animation (rig once, up to 10 animation clips). Includes skeleton templates (Mixamo, UE5 Mannequin, Unity Humanoid, Maya HumanIK, Blender Rigify, 3ds Max Biped, CC5, DAZ Genesis 9, meshyrig) and the full Meshy animation library (IDs 0–696). Use when the user wants to rig, skin or animate a character model. Holds the full input/output schema of both endpoints.",
    when: [
      "Rig a humanoid GLB (and optionally one animation): `meshy/rigging`.",
      "Rig once and get several animation clips (1–10 IDs): `meshy/rigging/multi-animation`.",
      "Animation IDs: `references/animation-library.md` in this skill lists every clip fal accepts (ID, name, category). Pick IDs from there — never guess one.",
      "The model must be a humanoid with clearly defined limbs. A Meshy 7.1 / 7.5 model can be rigged in its own generation call instead (rigging fields of the `meshy-7-1` / `meshy-7-5` skills).",
      "`fal-ai/meshy/rigging` and `fal-ai/meshy/rigging/multi-animation` are older IDs of the same endpoints (same schema).",
    ],
    endpoints: [
      { id: "meshy/rigging", example: { model_url: "https://example.com/character.glb" } },
      { id: "meshy/rigging/multi-animation", example: { model_url: "https://example.com/character.glb", animation_action_ids: [0, 1] } },
    ],
  },
  {
    name: "meshy-retexture",
    title: "Meshy 7 retexture — repaint an existing 3D model",
    description:
      "Retexture an existing 3D model with Meshy 7 on fal.ai (meshy/v7/retexture): new textures/PBR maps from a text or image style prompt, keeping the geometry. Use when the user wants to repaint, restyle or re-texture a 3D model. Holds the full input/output schema.",
    when: ["Repaint an existing model (`model_url`) from a text or image style: `meshy/v7/retexture`."],
    endpoints: [{ id: "meshy/v7/retexture", example: { model_url: "https://example.com/chest.glb", text_style_prompt: "Weathered oak with rusty iron bands" } }],
  },
  {
    name: "meshy-relief",
    title: "Meshy relief — image to 3D relief",
    description:
      "Turn an image into a 3D relief model with Meshy on fal.ai (meshy/relief). Use when the user wants a relief, embossed or bas-relief 3D model (coins, plaques, signs, carvings) from an image. Holds the full input/output schema.",
    when: ["An image to a 3D relief: `meshy/relief`."],
    endpoints: [{ id: "meshy/relief", example: { image_url: "https://example.com/logo.png" } }],
  },
];

/** Meshy's animation library page — the source fal's schema links for `animation_action_ids`. */
export const ANIMATION_LIBRARY_URL = "https://docs.meshy.ai/en/api/animation-library";
