## What a call costs

fal bills Nano Banana 3 by tokens (fal's exact rates are under each endpoint below). The output image is most of the cost, and it depends on `resolution`:

{{cost-table}}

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
