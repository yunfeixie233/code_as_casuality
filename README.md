# Code as Causality: project page

The `gh-pages` branch is the site at https://yunfeixie233.github.io/code_as_casuality/. There is no build
step: what is in this folder is what is served.

## Layout

```
index.html        the page
sw.js             service worker: keeps the page and watched walkthroughs for the next visit
assets/           what the page is made of
  app.js            all behaviour of index.html
  styles.css        all styles, also used by world/
  inter.woff2       the page's font (inter-italic.woff2 is its italic, used for prompts)
data/             what the page shows
  site.js           every word and every case on the page (window.SITE)
  cuts.json         size of each comparison clip, timing of the teaser clips, cache revisions
  outlines.json     the traced object outlines drawn in the teaser
  sources/          records of where each case came from; the page does not load them
media/            the heavy part (about 570 MB)
  films/            one walkthrough per case: <ID>.mp4, <ID>-fast.mp4, <ID>.jpg, <ID>-thumb.jpg
  cut/              short clips and stills cut for a case: <ID>-cmp.mp4, <ID>-first.mp4, ...
  world/            films of the worlds that take keys, one folder per world: film.mp4, draft.mp4 and a still of each
pusht2/           a playable demo. It is a page of its own and keeps its own copies of what it needs.
world/            the worlds that take keys: their rules (scenes/<id>.rules.js) and a page with every rule
tools/            helpers that are run by hand (below)
```

The addresses `index.html`, `sw.js`, `pusht2/`, `world/` and `media/cut/E02-final.jpg` (the link
preview picture) are public. Keep them where they are.

## Changing the page

- Words and cases: `data/site.js`. Layout and motion: `assets/app.js` and `assets/styles.css`.
- After any change under `assets/` or `data/`, run `node tools/bump.mjs`. The page has one version number.
  It is `VERSION` in `sw.js` and the `?v=` on the page's files in `index.html` and `world/index.html`.
  A new number makes browsers and the service worker fetch the new files.
- `assets/app.js` builds every media address in one place (`MEDIA`, `cut()`, `filmFile()` at the top).
  Moving a folder, or serving films from another host, is a change there and in `sw.js`.
- A row of comparisons plays its cases one after another, like the teaser. How long a finished case holds
  its last frame and fades is `END` and `FADE` in `world()` in `assets/app.js`.
- Teaser speed is the `PACE` table in `assets/app.js`. To try another pace without editing, open the page
  with `?pace=1.5` (slower) or `?pace=0.8` (faster).

## Adding a case

1. Put its walkthrough in `media/films/` and its cuts in `media/cut/`, named by the case ID.
2. Add its sizes to `data/cuts.json` and its text to `data/site.js` (`world`, `films`, and `hero` if it is
   one of the four teaser videos, which also needs an entry in `data/outlines.json`).
   The last row of the world model, "Action control", is `acts` in `data/site.js`: each case names a world
   in `world/replays.json`, and its `law` is a line copied from that world's rules file.
3. Run `node tools/audit.mjs`. It fails if the page asks for a file that is not there.
4. Run `node tools/bump.mjs`.

## Circles on a comparison

A red and a blue circle are drawn into a case's comparison clip (and a green one into its original video)
only when the difference sits in one small place that is easy to miss: a bulb at the edge of the frame,
keys in a dark room, a ball among clutter. When the difference fills the frame, or the circle would only
ring the subject, the clip carries none. `comparison.circles` in `data/sources/cases.json` records the
choice for each case, and the case's walkthrough film follows it: circles in both or in neither.
`python3 tools/plain-cut.py RAW_ROOT ID` cuts a clip without circles from the raw results.

The page asks for a case's clips and its film as `...?v=<rev>`, with `rev` from `data/cuts.json`. Give
the case a new `rev` whenever one of those files is replaced, or returning visitors keep the old one.

## Weight

GitHub Pages serves at most 1 GB per site. `node tools/audit.mjs` prints the weight of each folder and how
much of that limit is used, and lists media that nothing uses any more (`--unused` names the files).

Git keeps every old version of a video. Replacing a film adds its full size to the repository for good,
so re-encode a film only when it is final, and prefer adding a new file to rewriting an existing one.

## Preview

Any static server works, for example `python3 -m http.server 8000`, then open http://localhost:8000/.
