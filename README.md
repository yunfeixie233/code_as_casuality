# Code as Causality: Language Model Programs for Video World Modeling

The gallery runs inside the controller’s existing Video CaP Studio at
`/static/causality/index.html`. Open that path through a private Studio forward.
Use a fragment such as `#R19` to share a specific example through the same forward.

Each section has a single player. Choose a thumbnail, swipe across the picture, or
use the previous and next buttons. The arrow keys, Home and End also work when a
gallery button has focus. The selected clip loops until another clip is chosen.
Only one player runs at a time.

## Build on the controller

Set `VIDEO_CAP_ROOT` to the Video CaP checkout if it is not next to this repository.
The build uses its Python environment, teaser exporter, benchmark manifests, final
MiniMax-H3 and Video CaP v20.48 outputs, recorded drafts and Python programs.
Videos and review frames stay on the controller and are ignored by Git.

```sh
tools/run.sh --audit P05
tools/run.sh --jobs 3
tools/run.sh --deploy
../video-cap-v1/work/venv/bin/python tools/review.py --loops 2
```

The build publishes completed teasers individually to Studio. Use `--force P05`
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
