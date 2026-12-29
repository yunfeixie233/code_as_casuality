# Code as Causality: Language Model Programs for Video World Modeling

[Open the gallery](https://yunfeixie233.github.io/code_as_casuality/) on GitHub Pages.
Append a case fragment to link directly to an example, such as
[matching colors](https://yunfeixie233.github.io/code_as_casuality/#R19).

Each section has a single player. Choose a thumbnail, swipe across the picture, or
use the previous and next buttons. The arrow keys, Home and End also work when a
gallery button has focus. The selected clip loops until another clip is chosen.
Only one player runs at a time.

[Review the earlier teaser collection](https://yunfeixie233.github.io/code_as_casuality/?teasers#T13).
Both views automatically play the smaller 720p stream when available. Supported
browsers cache up to 384 MiB of completed videos for repeat viewing and offline
playback. The cache uses per-file revisions, so replacing one clip leaves the
other videos available.

## Build on the controller

Set `VIDEO_CAP_ROOT` to the Video CaP checkout if it is in a different location.
The build uses its Python environment, Playwright Chromium, the teaser exporter,
benchmark manifests and recorded results. Raw experiments and inspection frames
stay on the controller. The following commands rebuild two cases and both
playback qualities. The last command refreshes the local website catalog.

```sh
tools/run.sh --audit P07 P08
tools/run.sh --force --jobs 2 P07 P08
python3 tools/fast.py P07 P08
tools/run.sh --deploy
```

To rebuild the earlier collection, run
`../video-cap-v1/work/venv/bin/python tools/collection.py`. The collection uses the
reviewed specs in `work/teaser_50/clarity-v5/specs` and separate comparison points
for the corrected results. To update one existing example, pass its number,
such as `13` for T13.

Review the frames under `.build/<ID>/audit/`. The catalog and every referenced
stream, poster and thumbnail go to the root of the `gh-pages` worktree along with
the static files from `gallery/`. Push that branch to publish. Bump matching
asset revisions in the HTML, script and service worker when making shell changes.
Run `../video-cap-v1/work/venv/bin/python tools/review.py --loops 1` for browser
checks against the public gallery.

## How the animation works

`tools/cases.json` identifies each main selection and its zero-based pause frame.
`tools/annotations.json` pairs the red and blue markers with explanations and
selects one-based lines of the recorded Python program. Set `source_pause_frame`
there when the reference action happens at a different time from the error.
The older line ranges in the selection list are retained for compatibility.

Both feeds use the shared template in `$VIDEO_CAP_ROOT/teaser/web`.
Start with `teaser/TEMPLATE.md` and `teaser/web/template.json` in that checkout.
Change labels and timing there. The comparison, Python walkthrough, marker
placement and diffusion effects each have their own module.

The opening centers the input video, condition image or generation prompt.
The input slides left and stays still while MiniMax-H3 plays on the right.
Both hold as Code as Causality enters. The stage diagram then rises.
Stage One connects the prompt and any reference to a wireframe video stack.
The recorded MiniMax-H3 result fills the stack and slides into the left slot
for Stage Two. The Python program appears on the right. A wipe reveals the recorded Code Draft before the mosaic diffusion
sequence. All three panels return for the full replay. Red and blue circles
and explanations stay visible through the last frame. Edit positions for
moving objects in `tools/replay_tracks.json`, in defect order. The template
guide explains how to add points and how the player interpolates them.

## Sources

The gallery adapts the [Code as Pixels](https://github.com/hongyang-du/code_as_pixels)
design for [Video CaP benchmark](https://github.com/yunfeixie233/videocap-bench15)
comparisons. See `LICENSE-Code-as-Pixels` and `gallery/inter-license.txt`.
