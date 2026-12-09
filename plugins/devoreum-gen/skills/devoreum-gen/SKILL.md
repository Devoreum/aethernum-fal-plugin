---
name: devoreum-gen
description: Generate video (Veo 3.1, incl. start/end frame), music (Lyria), images and text (Gemini, Nano Banana) through Devoreum's hosted devoreum-gen service with the plugin's `dgen.mjs` script. It spends the service owner's Google Cloud free-trial credit ($280 cap). Use when a task needs a video clip, animation from a still, background music, or a Gemini Pro / Nano-Banana image or text.
---

# devoreum-gen: video, music, image and text generation

**devoreum-gen** is a guarded service that calls Google Vertex AI (Veo, Lyria, Gemini) on the owner's
Google Cloud free-trial credit. It enforces its own money caps and rate limits. This plugin ships the
client, `dgen.mjs` (Node 18+, no dependencies).

## Setup (once)

- **Service URL:** `https://fda61114-c291-419a-93f0-9dd934293707-19321.aethernum.dev` is built into the
  script. Set `DGEN_URL` only to point at a different deployment.
- **Access key:** ask the service owner for it and set it as **`DGEN_KEY`** in the environment
  (in Aethernum: Team page → Setup → Team variables → `DGEN_KEY`, "Team provides").
  **Never print the key or write it into a file.**
- Check the setup with `node "${CLAUDE_PLUGIN_ROOT}/scripts/dgen.mjs" status` (free). "unauthorized" means `DGEN_KEY` is missing or wrong.

In the commands below `dgen` stands for `node "${CLAUDE_PLUGIN_ROOT}/scripts/dgen.mjs"`.

## Money rules (read first)

- Every successful job **spends real credit**. Tell the user the worst-case cost before anything
  over **$1**, or before a batch, and get a yes. `--dry-run` prints the cost for free.
- **Images:** if a free image tool is available (e.g. a gemini-image skill), use that first. Use `dgen image` when the user asks for it, or for Pro / Nano-Banana quality.
- Start cheap: video `-m lite`, `--seconds 4`, `--res 720p`, no `--audio`. Go up only when asked.
- **Never suggest or link to "upgrade to a paid account"** for the Google Cloud billing. The project stays on the free trial. If something needs a paid account, say it's not available on the trial.
- Caps: **$280 total, $40 per day** (UTC), shared by everyone using the service. Check with `dgen status` (free).

## Commands

```bash
dgen status                                   # spend, caps, per-kind limits, models + prices (free)
dgen video "<prompt>" -o out/clip.mp4         # Veo; default lite, 4 s, 16:9, 720p, no audio
dgen video "<prompt>" --start a.png --end b.png -o out/clip.mp4   # animate from a still to another
dgen music "<prompt>" -o out/theme.wav        # Lyria, ~30 s, $0.10
dgen image "<prompt>" --aspect 16:9 -o out/   # default gemini-3.1-flash-image ($0.12)
dgen text  "<prompt>" --max-tokens 500        # answer printed on stdout
dgen get <job-id> -o out/                    # download files of a job made earlier / in the web UI (free)
dgen <kind> "<prompt>" --dry-run              # worst-case cost only, nothing sent
```

Video options: `-m lite|fast|full` ($0.15 / $0.40 / $0.75 per second), `--seconds 4|6|8`,
`--aspect 16:9|9:16`, `--res 720p|1080p`, `--audio`, `--start <img>`, `--end <img>` (needs `--start`).
Image `-m` choices: `gemini-nano-banana-3` (newest, best, ≈ $0.044 at 1K), `gemini-3.1-flash-image`, `gemini-3.1-flash-lite-image`, `gemini-nano-banana-2.1`,
`gemini-3-pro-image` (`gemini-2.5-flash-image` is refused on the trial). `--json` gives one JSON
line for scripts.

Save outputs **inside the project that needs them**. The saved paths are printed on stdout and
progress goes to stderr. Look at an image with the Read tool, or pull a video frame with
`ffmpeg -sseof -0.1 -i clip.mp4 -frames:v 1 last.png`, before using the result.

**Frames:** crop start and end images to the video's aspect (16:9 or 9:16) first. Otherwise Veo
adds black bars, e.g. `magick in.png -resize 1280x720^ -gravity center -extent 1280x720 start.png`.

## What happens and exit codes

`dgen` sends one job and waits out the service's rate limits by itself (text 6/min, image **1/min**,
video 2/min with 2 at once, music 2/min). It polls until the job is done (video takes 1–3 min,
so give the command a 10-minute timeout) and downloads the files.

| exit | meaning | what to do |
|---|---|---|
| 0 | done, files saved / text printed | use it |
| 1 | error (bad input, network, Google 5xx, service unreachable) | read the message; fix input, or tell the owner if the service is unreachable |
| 2 | **refused by Google, not charged** ("eligible paid billing account" etc.) | it comes and goes on the trial. Try **once** more later or another model; never loop |
| 3 | the service's cap or limit reached | stop and tell the user (`dgen status`) |

## Running several jobs

Run them one after another (or at most 2 videos side by side). `dgen` already spaces requests
under the limits. Never write retry loops around exit code 2. For many prompts, show the user
the total `--dry-run` cost first.

## Web UI

The service has a page with a queue, history and spend bar at its URL
(`https://fda61114-c291-419a-93f0-9dd934293707-19321.aethernum.dev/`; the access key is needed to log in).
Jobs made with `dgen` show up there too.
