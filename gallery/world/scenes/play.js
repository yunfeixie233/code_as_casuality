// The worlds that are played with something other than walking: a car, a wing, a blade.
// The rules run here, sixty times a second, and the picture is the bare draft. A scripted player holds the
// controls until a visitor takes them. The same scripted play, painted by the video model, is one tap away.
import { Studio } from "./kit.js";

const params = new URLSearchParams(location.search), WORLDS = ["drive", "glide", "slice"];
const key = WORLDS.includes(params.get("scene")) ? params.get("scene") : "drive";
const [rules, look] = await Promise.all([import(`./${key}.rules.js`), import(`./${key}.js`)]);
const { META, HZ, FPS, FRAMES } = rules;
const $ = id => document.getElementById(id);
const view = $("view"), frame = view.parentElement, map = $("map"), film = $("film"), src = $("src"), note = $("note");
const pad = $("stick"), knob = pad.firstElementChild, finger = $("touch");
const touch = matchMedia("(pointer: coarse)").matches || params.has("touch");

document.title = `${META.title} · Code as Frames`;
$("title").textContent = META.title;
$("lede").textContent = META.lede;
for (const link of document.querySelectorAll(".wd-worlds a")) if (link.dataset.scene === key) link.setAttribute("aria-current", "page");
$("keys").append(...META.keys.map(([a, b, label]) => {
  const item = document.createElement("span");
  item.innerHTML = `<kbd>${a}</kbd><kbd>${b}</kbd> ${label}`;
  return item;
}));
$("keys").hidden = !META.keys.length;

const studio = new Studio(view, look.SETUP), stage = look.build(studio), script = rules.episode();
const io = { keys: new Set(), stick: null, pointer: null };
// The live state, who holds the controls, the rows logged so far, and the row on screen.
let state, auto, hist, now;
// A play painted by the video model: which one, and its rows if it brought its own.
let style = null;
const painted = {};

function restart(scripted = true, upTo = 0) {
  state = rules.start();
  auto = scripted;
  hist = [];
  stage.reset();
  now = script[0];
  // Catch the scripted play up to a frame, posing as it goes so a trailing camera is where it would be.
  while (hist.length < upTo) {
    const before = hist.length;
    advance();
    if (hist.length > before) stage.pose(now, hist, hist.length - 1, 1 / FPS);
  }
  note.textContent = META.takeover;
  note.hidden = !auto;
}

function advance() {
  const act = auto ? rules.policy(state) : rules.input(io, state);
  rules.step(state, act);
  now = rules.row(state, act);
  if (Math.floor(state.tick * FPS / HZ) !== Math.floor((state.tick - 1) * FPS / HZ)) {
    hist.push(now);
    if (hist.length > 4800) hist.splice(0, 1200);
  }
}

// A visitor's first move takes the controls: the play starts over in their hands.
function take() {
  if (style) show(null);
  if (auto) restart(false);
}

function fit() {
  const width = frame.clientWidth, height = frame.clientHeight;
  if (width && height) studio.size(width, height, Math.min(devicePixelRatio || 1, touch ? 1.5 : 2));
}
new ResizeObserver(fit).observe(frame);
fit();

const out = $("out"), cells = [];
function readout(row) {
  META.readout(row).forEach(([label, value], i) => {
    if (!cells[i]) {
      const line = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = label;
      line.append(dt, dd);
      out.append(line);
      cells[i] = dd;
    }
    if (cells[i].textContent !== value) cells[i].textContent = value;
  });
}

function board(row, rows, index) {
  const ratio = Math.min(devicePixelRatio || 1, 2), size = map.clientWidth;
  if (!size) return;
  if (map.width !== Math.round(size * ratio) || map.height !== map.width) map.width = map.height = Math.round(size * ratio);
  const g = map.getContext("2d");
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  rules.board(g, size, row, rows, index);
}

// The action on screen: a knob for what has an axis, a ring where the blade touches.
function action(row) {
  if (META.stick) {
    const [x, y] = META.stick(row), reach = pad.clientWidth * 0.3;
    pad.hidden = false;
    knob.style.transform = `translate(${x * reach}px, ${y * reach}px)`;
  }
  if (META.pointer) {
    const at = META.pointer(row);
    finger.hidden = !at;
    if (at) finger.style.transform = `translate(${at[0] * frame.clientWidth}px, ${at[1] * frame.clientHeight}px)`;
  }
}

let last = performance.now(), debt = 0, running = true, handle = 0;
function tick(time) {
  handle = 0;
  const dt = Math.min(0.1, (time - last) / 1000);
  last = time;
  if (style) {
    // The film is the clock: the board and the action follow its frame.
    const rows = painted[style].rows || script, index = Math.min(rows.length - 1, Math.floor(film.currentTime * FPS + 0.001));
    board(rows[index], rows, index);
    readout(rows[index]);
    action(rows[index]);
  } else {
    debt += dt * HZ;
    for (let n = 0; debt >= 1 && n < 8; n++, debt--) advance();
    if (debt >= 1) debt = 0;
    if (auto && hist.length >= FRAMES) restart(true);
    stage.pose(now, hist, hist.length - 1, dt);
    studio.render();
    board(now, hist, hist.length - 1);
    readout(now);
    action(now);
  }
  if (running) handle = requestAnimationFrame(tick);
}
function wake() {
  if (handle || !running) return;
  last = performance.now();
  handle = requestAnimationFrame(tick);
}
new IntersectionObserver(([entry]) => {
  running = entry.isIntersecting;
  if (style) running ? film.play().catch(() => {}) : film.pause();
  if (running) wake();
  else io.keys.clear();
}).observe(frame);

addEventListener("keydown", e => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.("input,textarea,select")) return;
  if (e.code === "KeyR" && !e.repeat) return show(null, true);
  if (!META.keys.length || !/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)) return;
  if (e.code.startsWith("Arrow")) e.preventDefault();
  take();
  io.keys.add(e.code);
});
addEventListener("keyup", e => io.keys.delete(e.code));
addEventListener("blur", () => io.keys.clear());

if (META.pointer) {
  // The blade follows the pointer while it is pressed on the picture.
  const aim = (e, down) => {
    const box = frame.getBoundingClientRect();
    io.pointer = { u: (e.clientX - box.left) / box.width, v: (e.clientY - box.top) / box.height, down };
  };
  view.addEventListener("pointerdown", e => { take(); aim(e, true); view.setPointerCapture(e.pointerId); });
  view.addEventListener("pointermove", e => { if (io.pointer) aim(e, io.pointer.down); });
  for (const type of ["pointerup", "pointercancel"]) view.addEventListener(type, e => aim(e, false));
} else if (touch) {
  // A thumb pad stands in for the keys on a phone.
  const aim = e => {
    const box = pad.getBoundingClientRect(), reach = box.width / 2;
    let x = (e.clientX - box.left - reach) / reach, y = (e.clientY - box.top - reach) / reach;
    const size = Math.hypot(x, y);
    if (size > 1) { x /= size; y /= size; }
    io.stick = { x, y };
  };
  pad.addEventListener("pointerdown", e => { take(); aim(e); pad.setPointerCapture(e.pointerId); });
  pad.addEventListener("pointermove", e => { if (io.stick) aim(e); });
  for (const type of ["pointerup", "pointercancel"]) pad.addEventListener(type, () => { io.stick = null; });
}

// Switch between the draft and a painted play. The scripted play keeps its place across the switch.
// Checks a painted play brought with it, as lines under the readout.
function facts(list) {
  for (const old of document.querySelectorAll(".wd-fact")) old.remove();
  for (const [label, value] of list || []) {
    const line = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
    line.className = "wd-fact";
    dt.textContent = label;
    dd.textContent = value;
    line.append(dt, dd);
    $("match").after(line);
  }
}

// How far a painted play obeys the code, once its numbers are in.
function told(name) {
  const match = Object.values(name && painted[name].match || {});
  facts(name && painted[name].facts);
  $("match").hidden = !match.length;
  $("match").querySelector("dd").textContent = match.length ? `${Math.round(match.reduce((sum, v) => sum + v, 0) / match.length * 100)}%` : "";
}

function show(name, fresh = false) {
  const frameNow = style ? Math.floor(film.currentTime * FPS) : auto ? hist.length : 0;
  style = name;
  for (const button of src.children) button.setAttribute("aria-pressed", String((button.dataset.style || null) === name));
  film.hidden = !name;
  told(name);
  if (name) {
    const from = `../../media/world/${key}-${name}/render.mp4`;
    if (film.dataset.from !== from) {
      film.dataset.from = from;
      film.src = from;
    }
    film.currentTime = fresh ? 0 : frameNow % FRAMES / FPS;
    film.play().catch(() => {});
    note.hidden = true;
  } else {
    film.pause();
    restart(true, fresh ? 0 : frameNow % FRAMES);
    last = performance.now();
    debt = 0;
  }
}

src.firstElementChild.addEventListener("click", () => show(null));
$("restart").addEventListener("click", () => show(null, true));
fetch("../replays.json").then(reply => reply.ok ? reply.json() : {}).catch(() => ({})).then(all => {
  for (const name of all[key] || []) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.style = name;
    button.textContent = name[0].toUpperCase() + name.slice(1);
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => show(name));
    src.append(button);
    painted[name] = {};
    fetch(`../../media/world/${key}-${name}/state.json`).then(reply => reply.json()).then(state => {
      Object.assign(painted[name], { rows: state.rows, match: state.match, facts: state.facts });
      if (style === name) told(name);
    }).catch(() => {});
  }
  if (params.has("style") && painted[params.get("style")]) show(params.get("style"));
});

restart(true);
wake();
// For checks from the console and from tests.
window.world = { get state() { return state; }, get auto() { return auto; }, get row() { return now; }, get style() { return style; }, io, restart, show, studio, film };
