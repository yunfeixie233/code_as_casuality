# Code as Causality: Language Model Programs for Video World Modeling

[Open the gallery](https://yunfeixie233.github.io/code_as_casuality/) on GitHub Pages.
Append a case fragment to link directly to an example, such as
[matching colors](https://yunfeixie233.github.io/code_as_casuality/#R19).

Each section has a single player. Choose a thumbnail, swipe across the picture, or
use the previous and next buttons. The arrow keys, Home and End also work when a
gallery button has focus. The selected clip loops until another clip is chosen.
Only one player runs at a time.

## Build on the controller

Set `VIDEO_CAP_ROOT` to the Video CaP checkout if it is not next to this repository.
The build uses its Python environment, teaser exporter, benchmark manifests, final
MiniMax-H3 and Video CaP v20.48 outputs, recorded drafts and Python programs.
Raw experiments and review frames stay on the controller. The `gh-pages` branch
contains the static site, finished comparison videos, posters and thumbnails.
The `main` branch contains the source and selection data.

```sh
tools/run.sh --audit P05
tools/run.sh --jobs 3
tools/run.sh --deploy
../video-cap-v1/work/venv/bin/python tools/review.py --loops 2
```

The build publishes each finished teaser to the private Studio preview at
`/static/causality/index.html`. The public site updates only when the
`gh-pages` branch is pushed. Use `--force P05`
to replace one. Use `--deploy` on its own after changing the gallery UI.
Review captures are under `.build/review/` for desktop and emulated phone widths.

Rows in `tools/cases.json` give the shortlist ID, task, zero-based comparison
frame, inclusive one-based program line range, and code caption. The two output
panels share a playback clock. The comparison pauses at the selected frame before
showing the recorded draft, a program excerpt, and a replay. Timing is condensed
for presentation. These are qualitative selections.

## Sources

The gallery adapts the [Code as Pixels](https://github.com/hongyang-du/code_as_pixels)
design for [Video CaP benchmark](https://github.com/yunfeixie233/videocap-bench15)
comparisons. See `LICENSE-Code-as-Pixels` and `gallery/inter-license.txt`.
