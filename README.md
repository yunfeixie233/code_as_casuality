# Code as Causality: Language Model Programs for Better Video Diffusion and World Modeling

[Open the project page](https://yunfeixie233.github.io/code_as_casuality/) on GitHub Pages.

The published site is the `gh-pages` branch, and the page is edited there: `index.html`,
`assets/`, `data/site.js`, the worlds page in `world/`, the PushT2 demo in `pusht2/` and the
media. After a change on that branch, `node tools/bump.mjs` raises the page's version and
`node tools/audit.mjs` checks that nothing the page needs is missing. This branch holds the
sources: the tools and selection data behind the clips, the worlds' rules and drawings, the
T Pushing game, the PushT2 demo, and in `gallery/` an earlier state of the page's shell.

## The shell in `gallery/`

`gallery/index.html` has five parts. The teaser plays the pipeline for one generation case and
one editing case: first pass or input video, SAM 3 tracks, the program, the render.
Three stills state the insight. The world model section compares MiniMax-H3 with
Code as Causality for physical laws, causality, motion simulation and microscopic
dynamics, with the program line that carries each law. The playable T-pushing scene
is mounted from `gallery/pusht/`. The last grid opens every full walkthrough. The published
page has changed since: it no longer mounts the game, and its worlds are the "Action
control" row.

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

## Worlds

`gallery/world/` holds six small worlds (drive, glide, push, slice, ski, strike). In each, a few rules written as code take the keys
and keep the state, a scripted player holds the keys for fifteen seconds, and a video model
paints the play from a bare draft of it. On the site they are the last row of the world
model, "Action control", read left to right: one of the rules with the size of its rules
file (`bytes`, which `tools/audit.mjs` checks against the file), the draft those rules drew,
and the painted film, both with the held keys drawn in (`acts` in the site's `data/site.js`, built by
`acts()` in `assets/app.js`; both live on the `gh-pages` branch). `world/` is the page with
every rule beside its film.

| World | Rules | Keys |
| --- | --- | --- |
| push | `push.rules.js`: contact, friction, the T's slide and spin | walk, steer, run |
| drive | `drive.rules.js`: bicycle model, grip, a traffic light | gas, brake, wheel |
| glide | `glide.rules.js`: height for speed, banked turns, rising air | pitch, roll |
| slice | `slice.rules.js`: which fruit is thrown, ballistic flight, a stroke parts it | a swipe |
| ski | `ski.rules.js`: the slope's pull, turns on the skis' edges, a plough, two gates | tuck, edge, plough |
| strike | `strike.rules.js`: blows that knock the creature back, a fuse, a burst that leaves a pit | walk, sidestep, strike |

Nothing is computed while a visitor watches. Each world is `<name>.rules.js` (rules, scripted
player, what happens in words, which keys are held) and `<name>.js` (the bare drawing, lit
by one sun so that the model has shadows to keep) under `world/scenes/`; `kit.js` is what the
drawings share.

A play is saved as a clip (draft frames, the same frames as object ids, the logged state,
one sentence per stretch the model paints) and painted by `experiments/world/replay.py` in
`video-cap-v1`, which also keeps a copy of these worlds and tools. A style is a prompt and
the names SAM 3 should look for, kept in `tools/world_styles.json`. A run names the noise,
the steps and what each object keeps, such as
`{"scale": 2, "sigmas": ["0.98"], "steps": 4, "whole": true, "objects": 0.9, "share": {"light": 0.3}, "grow": {"light": 16}}`;
the runs behind the site's films are in `experiments/world/plans/site_films.json` there.

```sh
# world/scenes/export.html?scene=drive&save downloads drive.tar
python3 tools/world_clip.py drive.tar --style town
# paint drive-town.npz in video-cap-v1, then:
python3 tools/world_light.py drive-town.npz <run>/drive-town-x2
python3 tools/world_replay.py <run>/drive-town-x2/sigma0.98-steps4-turbo4-w --scene drive --style town
```

`world_replay.py` draws the held keys into the film and into the draft, saves a first frame
of each (`poster.jpg`, `draft.jpg`) and a small still for the row's button (`mini.jpg`,
`--mini-at FRAME`), and lists the world in `gallery/world/replays.json`. `tools/world_push_plan.mjs` plans the push play.

Four things decide who draws the picture.

The draft's look. The model keeps the coarse look of what it is given, so a draft of balls on
sticks, bare boxes and flat bright colours comes back as a cartoon, at any setting that still
follows it. A draft that a camera could have seen comes back as footage: uneven dark tree
crowns, walls with rows of windows, muted ground that drifts in tone, a low sun with long
shadows, and a camera where a film crew would put one (low behind the car, on a mast over
the field). `kit.js` holds these shapes. The draft also has to show how fast things go by: a
plain road or one even green looks the same at any speed, and the model then picks a pace of
its own in every stretch. Dashes on the road and woods and fields under the glider tie the
film's speed to the code's.

Sigma is how much of the draft is replaced by noise before the model paints. At 0.98 the
model paints a whole world and the code's objects stay where they are. At 0.99 the film looks
real even from a plain draft, but the car stops turning and the T becomes another block. At 1
the draft is gone: the film is stable and real for fifteen seconds and does nothing the code
said. At 0.97 a natural-looking draft still comes back as footage and the film keeps the
code's speed and small things better: the drive's lamp shows the logged colour on every frame
at 0.97 and on three in four at 0.98. The 4-step model paints more freely than the full model at the same sigma, which stays
closer to the draft's flat surfaces.

A share holds one object tighter than the scene, and it has to be far below 1 to count: in a
scene at 0.98 a traffic light at 0.92 is repainted with a colour of the model's own, at 0.3
it keeps its place and its state. `grow` widens a held object by one 16-pixel token and by
three frames to each side, or the model's tokens average a small or moving object away.

The prompt. Each stretch of about four seconds gets its own sentence from the rules'
`describe`, and it says what the camera sees: which fruit fly and which is spared, that the
car steers round a corner. One stretch holds one event: a rule that runs across two
stretches is painted twice or not at all. Every prompt ends with "in one continuous, unbroken take with no
cuts", or the model opens a new shot behind the frames it was given to continue. What the
prompt leaves open the model fills in, so the sentence also gives the pace ("slowly, at an
easy town speed"; a "car commercial" drives fast), the side of the picture when the camera
stands still ("walks round to the right-hand end of the block and pushes it to the left"),
and the number of things in view ("one glowing orange hoop ahead, nothing else in the air").

The length of what is painted at once. The model is trained on clips of 124 to 362 frames, so
a 15-second clip fits in one piece: `"whole": true` in a run paints all 362 frames together,
from the clip's prompt for the whole film (`world_clip.py --whole`, by default the stretches'
sentences in order). Nothing is handed from stretch to stretch, so the film has no seams and
one look from the first frame to the last, and it takes no longer (about 11 minutes on one
H100 at 1280x768). Painted a stretch of 124 frames at a time, each stretch is shown the last
17 frames of the one before with 22% noise on them and is free after that: the look drifts
from stretch to stretch and the picture jumps where one takes over. `"fade": true` turns the
jump into a dissolve, which still shows as a drift; `carry` only moves it 17 frames on. Keep
the stretches for clips longer than 362 frames.

A whole film follows the draft more closely than stretches do at the same noise, so it needs
more of it to look like a photograph. Measured at 1280x768: the drive at 0.99 (the lamp as
coded on 98% of frames; 0.985 still looks rendered, 0.995 loses the route), the glide at
0.985 (0.995 moves the camera under the wing), the push at 0.98 (0.985 adds a second person).
At 0.99 the car rolled through its stop until the prompt said that nothing in the picture
moves while it stands: a state with no motion in it has to be told, the draft alone does not
hold it at that noise.

A fixed camera can keep its background exactly. `world_plate.py clip.npz render.mp4` takes
the background a first film painted, as what each pixel shows while no object is near it,
and writes a clip at the film's size with that background as the draft and the code's
objects on top. A whole run of that clip with `"scale": 1, "scene": 0`, the objects at 1.0
and `"grow": 32` repaints only the objects: the background cannot change, and the model has
nowhere to add objects of its own. The slice film is made this way, at 0.92. Install it with
`world_replay.py <arm> --draft <the code's draft>.mp4` so the page still shows the code's draft.

The model paints what the draft shows of an object, so a state the film must show has to be
visible in the draft. The slice draft turns each half's cut face to the camera and gives it
that fruit's flesh, and the halves have a mask of their own (`halves`): with the faces
edge-on, an orange or a tomato was painted whole after its cut. Above 0.95 the model starts
to swap fruit, so the halves stay at 0.92 to 0.95.

The two first-person worlds were painted in one piece at 2x. The ski run (`ski`, style
`alps`) is at 0.985 with the gates at 0.3 and the skis at 0.6, both grown by 16: both gates
come up on the draft's frames and side. The storm fight (`strike`, style `storm`) is at 0.99
with the creature at 0.6, the pit at 0.5 and the sword hand at 0.75, grown by 16. Its first
draft had ball-crowned trees and cone tufts and came back as a game render at every noise
level; without them, with smoother rock and a prompt that names a live-action film, the same
rules came back as footage. The creature's flashing, the blast and the pit sit on the
draft's frames; lightning does not, the model places its own. The strike film on the site
has since been replaced by another render.

`world_light.py` reads the painted lamp's colour against the logged state, and the run finds
every object in the painted video with SAM 3 and reports its overlap with the masks the code
drew: that is how far the picture obeys the code.

## T Pushing

The game is in `gallery/pusht/`. It is not on the published site at present.
Use WASD on the left and IJKL on the right, drag an arm or hold the on-screen
keys. Select **Edit target** to move, turn or hide the outline. The game pauses
at 90% intersection over union. A new move resumes the simulation. R resets
the arms and block while keeping the target. The game runs on the device
using [one segmented frame and Planck.js](gallery/pusht/README.md).

## Build on the controller

The static game is in `gallery/pusht/`. To refresh the camera assets and
game from the controller checkout, run `python3 tools/pusht.py`. Copy that
directory alongside the site shell into the Pages worktree. To check the
deployed game, run
`../video-cap-v1/work/venv/bin/python tools/review_pusht.py`. Its `--url`
option takes the gallery root including its trailing slash.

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
stream, poster and thumbnail go to the `gh-pages` worktree. The page's own files on
that branch are edited in place, not copied from `gallery/`. Push that branch to publish.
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

The page adapts the [Code as Pixels](https://github.com/hongyang-du/code_as_pixels)
design for [Video CaP benchmark](https://github.com/yunfeixie233/videocap-bench15)
comparisons. See `LICENSE-Code-as-Pixels` and `gallery/inter-license.txt`.
