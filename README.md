# Code as Frames: Language Model Programs for Better Video Diffusion and World Modeling

[Open the project page](https://yunfeixie233.github.io/code_as_casuality/) on GitHub Pages.

The page has five parts. The teaser plays the pipeline for one generation case and
one editing case: first pass or input video, SAM 3 tracks, the program, the render.
Three stills state the insight. The world model section compares MiniMax-H3 with
Code as Frames for physical laws, causality, motion simulation and microscopic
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

## Playable worlds

`gallery/world/` holds four small worlds. In each, a few rules written as code keep the
state, the page draws that state bare (flat boxes on a plain ground), and a video model
paints the world from the bare draft.

| World | Rules | Action |
| --- | --- | --- |
| `world/` push | `rules.js`: contact, friction, the T's slide and spin | walk, steer |
| `world/scenes/?scene=drive` | `drive.rules.js`: bicycle model, grip, a traffic light | gas, brake, wheel |
| `world/scenes/?scene=glide` | `glide.rules.js`: height for speed, banked turns, rising air | pitch, roll |
| `world/scenes/?scene=slice` | `slice.rules.js`: ballistic throws, a stroke parts a ball | a swipe |

No language model and no video model runs while a visitor plays. A scripted player holds
the controls until the visitor takes them, and its actions show on the pad. Each world
adds `<name>.rules.js` (rules, scripted player, input, board) and `<name>.js` (the bare
drawing) under `world/scenes/`; `kit.js` is what the drawings share.

A scripted play is saved as a clip (draft frames, the same frames as object ids, the
logged state) and painted by the video model in `video-cap-v1`. A style is a prompt and
the names SAM 3 should look for, kept in `tools/world_styles.json`:

```sh
# world/scenes/export.html?scene=drive&save downloads drive.tar; Save clip on world/ does the same for your own play
python3 tools/world_clip.py drive.tar --style town coast \
  --act "The car turns right at the crossing and stops at a red traffic light."
cd ../video-cap-v1
python scripts/sagemaker/submit_world.py ../code_as_casuality/drive-town.npz --queue vla-ondemand --parallel \
  --runs '[{"scale": 2, "sigmas": ["0.98"], "steps": 4, "tag": "pin", "share": {"light": 0.3, "car": 0.9}, "grow": 16}]'
cd ../code_as_casuality
python3 tools/world_light.py drive-town.npz <run>/drive-town-x2
python3 tools/world_replay.py <run>/drive-town-x2/sigma0.98-steps4-turbo4-pin --scene drive --style town \
  --match car --fact "Light as coded=95%"
```

Three settings decide who draws the picture.

Sigma is how much of the draft is replaced by noise before the model paints. Up to 0.88 the
bare draft comes back almost as it went in, at 0.94 the model paints surfaces and some scenery
and everything stays where the code put it, at 0.98 it paints a whole world and starts to
move and invent things.

A share holds one object tighter than the scene, and it has to be far below 1 to count: in a
scene at 0.98 a traffic light at 0.92 is repainted with a colour of the model's own, at 0.3
it keeps its place and its state. `grow` widens a held object by one 16-pixel token and by
three frames to each side. Without it the model's tokens average a small or moving object
away and hand it back to the scene: the light was right on 28% of its frames at share 0.5
and on 95% at share 0.3 with `grow`.

The prompt paints what it names. Naming the rings or the fruit makes the model add its own,
so a caption describes the scenery and the motion, and leaves what carries state to the draft.

The run finds every object in the painted video with SAM 3 and reports its overlap with the
masks the code drew, and `world_light.py` reads the painted lamp's colour against the logged
state: that is how far the picture obeys the code. The last command encodes one render for
the web into `gallery/media/world/` and lists it in `gallery/world/replays.json`; the page
then offers the style next to Code draft, shows the numbers, and the board and the action
pad follow the film. `--match` names the objects whose overlap is shown: leave out one whose
prompt covers another region than its mask, like a traffic light without its pole or a hang
glider with its pilot, which SAM 3 does not match in the draft either.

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
