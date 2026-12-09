## What a call costs

fal bills these tools by tokens (fal's exact rates are under each endpoint below). The output images are most of the cost, and each one depends on `resolution`:

{{cost-table}}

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
