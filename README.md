# Code as Causality: Language Model Programs for Video World Modeling

[Open the project page](https://yunfeixie233.github.io/code_as_casuality/) on GitHub Pages.

The page has five parts. The teaser plays the pipeline for one generation case and
one editing case: first pass or input video, SAM 3 tracks, the program, the render.
Three stills state the insight. The world model section compares MiniMax-H3 with
Code as Causality for physical laws, causality, motion simulation and microscopic
dynamics, with the program line that carries each law. The playable T-pushing scene
is mounted from `pusht/`, which is kept on the `gh-pages` branch. The last grid opens
every full walkthrough.

`gallery/sw.js` serves the page files cache-first. After changing one, raise its
`?v=` number in `gallery/index.html` and `gallery/sw.js`, and raise `SHELL`.

## Page clips

The page reads its clips from `gallery/media/cut/`, cut from the finished teasers.
Copy and case selection are in `gallery/data.js`.

```sh
python3 tools/cut.py            # comparison clips and teaser stages, writes gallery/cuts.json
python3 tools/cut.py P05 G20    # selected teasers only
python3 tools/outline.py        # teaser object outlines, writes gallery/outlines.json
```

`tools/cut.py` needs `ffmpeg`, NumPy and OpenCV. It finds the panels in each teaser
by their layout. White-canvas clips need a rectangle in `MANUAL`. The outlines in
`gallery/outlines.json` are traced from colour on the teaser frames. They stand in
for the recorded SAM 3 masks, which stay on the controller.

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

The page adapts the [Code as Pixels](https://github.com/hongyang-du/code_as_pixels)
design for [Video CaP benchmark](https://github.com/yunfeixie233/videocap-bench15)
comparisons. See `LICENSE-Code-as-Pixels` and `gallery/inter-license.txt`.
