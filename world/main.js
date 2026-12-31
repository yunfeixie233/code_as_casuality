import { Bare } from "./bare.js?v=1";
import { drawMap } from "./map.js";
import { start, step, wrap, HZ, T, GOAL } from "./rules.js";

const FPS = 24, KEEP = 20 * 60 * FPS, CLIP = [640, 384], WINDOW = 124;
const $ = id => document.getElementById(id);
const view = $("view"), map = $("map"), frame = view.parentElement;
const params = new URLSearchParams(location.search);
const touch = matchMedia("(pointer: coarse)").matches || params.has("touch");

// The draft is drawn bare: what the rules hold, and nothing a video model should be the one to paint.
const stage = new Bare(view);
const cam = { yaw: Math.PI };
const keys = new Set();
let state = start(), stick = null, log = [], shown = "", acted = [0, 0, 0];
// A recorded play, painted by the video model in one style or another: the one chosen, whether it is on screen,
// and the frame it is at.
const film = $("film"), src = document.querySelector(".wd-src");
let replay = null, watching = false, at = -1;
const painted = {};

// Where the player points, turned from the screen into the world.
function command() {
  let ahead = (keys.has("KeyW") || keys.has("ArrowUp")) - (keys.has("KeyS") || keys.has("ArrowDown"));
  let side = (keys.has("KeyD") || keys.has("ArrowRight")) - (keys.has("KeyA") || keys.has("ArrowLeft"));
  if (stick) { ahead = -stick.y; side = stick.x; }
  const size = Math.hypot(ahead, side);
  if (size > 1) { ahead /= size; side /= size; }
  const fx = Math.sin(cam.yaw), fy = Math.cos(cam.yaw), run = keys.has("ShiftLeft") || keys.has("ShiftRight") || (!!stick && size > 0.9);
  acted = [ahead, side, +run];
  return { x: fx * ahead - fy * side, y: fy * ahead + fx * side, run };
}

// The state is logged at the video frame rate. This is what a renderer is handed.
function record() {
  if (Math.floor(state.tick * FPS / HZ) === Math.floor((state.tick - 1) * FPS / HZ)) return;
  const { hero, block } = state, r = v => Math.round(v * 1000) / 1000;
  log.push([state.tick, r(hero.x), r(hero.y), r(hero.face), hero.gait, r(block.x), r(block.y), r(block.a), r(cam.yaw), ...acted.map(r)]);
  if (log.length > KEEP) log.splice(0, log.length - KEEP);
}

// One logged row, as a pose the stage and the board can draw.
function pose(rows, i, goal) {
  const [, x, y, face, gait, tx, ty, ta, yaw] = rows[i], before = rows[Math.max(0, i - 1)];
  const off = Math.hypot(tx - goal.x, ty - goal.y), skew = Math.abs(wrap(ta - goal.a));
  return { hero: { x, y, face, gait, vx: (x - before[1]) * FPS, vy: (y - before[2]) * FPS }, block: { x: tx, y: ty, a: ta }, goal, off, skew, reached: off < GOAL.near && skew < GOAL.turn, yaw };
}

function restart() {
  leave();
  state = start();
  log = [];
  cam.yaw = Math.PI;
  stage.settled = false;
}

function readout(state) {
  const { hero, block } = state, f = v => (Math.abs(v) < 0.05 ? 0 : v).toFixed(1), deg = a => Math.round(a * 180 / Math.PI);
  const text = `${f(hero.x)}, ${f(hero.y)}|${f(block.x)}, ${f(block.y)}, ${deg(block.a)}°|${f(state.off)} m, ${deg(state.skew)}°`;
  if (text === shown) return;
  shown = text;
  const [a, b, c] = text.split("|");
  $("outHero").textContent = a;
  $("outT").textContent = b;
  $("outGoal").textContent = c;
  $("done").hidden = !state.reached;
}

function fit() {
  const width = frame.clientWidth, height = frame.clientHeight;
  if (width && height) stage.resize(width, height, Math.min(devicePixelRatio || 1, touch ? 1.5 : 2));
}
new ResizeObserver(fit).observe(frame);
fit();

let last = performance.now(), debt = 0, running = true, handle = 0, slow = 0;
function tick(now) {
  handle = 0;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (watching && stick) leave(true);
  if (watching) {
    const shot = follow();
    act(replay.rows[at]);
    if (film.hidden) stage.render();
    drawMap(map, shot, shot);
    readout(shot);
    if (running) handle = requestAnimationFrame(tick);
    return;
  }
  slow = dt > 0.04 ? slow + 1 : 0;
  if (slow > 20 && !params.has("hold") && stage.lighten()) slow = 0;
  debt += dt * HZ;
  for (let n = 0; debt >= 1 && n < 8; n++, debt--) {
    step(state, command());
    record();
  }
  if (debt >= 1) debt = 0;
  // Steering turns the view with the pusher, so what it pushes stays in front.
  const steer = stick ? stick.x : (keys.has("KeyD") || keys.has("ArrowRight")) - (keys.has("KeyA") || keys.has("ArrowLeft"));
  cam.yaw += ((keys.has("KeyQ") - keys.has("KeyE")) * 1.7 - steer * 1.25) * dt;
  stage.update(state, cam, dt, now / 1000);
  stage.render();
  drawMap(map, state, cam);
  readout(state);
  if (running) handle = requestAnimationFrame(tick);
}
function wake() {
  if (handle || !running) return;
  last = performance.now();
  handle = requestAnimationFrame(tick);
}
new IntersectionObserver(([entry]) => {
  running = entry.isIntersecting;
  if (watching) running ? film.play().catch(() => {}) : film.pause();
  if (running) wake();
  else keys.clear();
}).observe(frame);

addEventListener("keydown", e => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.("input,textarea,select")) return;
  if (e.code === "KeyR" && !e.repeat) return restart();
  if (!/^(Key[WASDQE]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(e.code)) return;
  if (e.code.startsWith("Arrow")) e.preventDefault();
  if (/^(Key[WASD]|Arrow)/.test(e.code)) leave(true);
  keys.add(e.code);
});
addEventListener("keyup", e => keys.delete(e.code));
addEventListener("blur", () => keys.clear());

// Drag on the picture to look around.
let drag = null;
view.addEventListener("pointerdown", e => {
  drag = { id: e.pointerId, x: e.clientX };
  view.setPointerCapture(e.pointerId);
});
view.addEventListener("pointermove", e => {
  if (!drag || drag.id !== e.pointerId) return;
  cam.yaw -= (e.clientX - drag.x) * 0.006;
  drag.x = e.clientX;
});
for (const type of ["pointerup", "pointercancel"]) view.addEventListener(type, () => { drag = null; });

// A thumb pad stands in for the keys on a phone. In a replay it shows the recorded action.
const pad = $("stick"), knob = pad.firstElementChild;
function act(row) {
  const on = !!row && row.length > 9;
  pad.hidden = !on && !touch;
  knob.style.transform = on ? `translate(${row[10] * pad.clientWidth * 0.3}px, ${-row[9] * pad.clientWidth * 0.3}px)` : "";
}
if (touch) {
  pad.hidden = false;
  const aim = e => {
    const box = pad.getBoundingClientRect(), reach = box.width / 2;
    let x = (e.clientX - box.left - reach) / reach, y = (e.clientY - box.top - reach) / reach;
    const size = Math.hypot(x, y);
    if (size > 1) { x /= size; y /= size; }
    stick = { x, y };
    knob.style.transform = `translate(${x * reach * 0.6}px, ${y * reach * 0.6}px)`;
  };
  pad.addEventListener("pointerdown", e => { pad.setPointerCapture(e.pointerId); aim(e); });
  pad.addEventListener("pointermove", e => { if (stick) aim(e); });
  for (const type of ["pointerup", "pointercancel"]) pad.addEventListener(type, () => { stick = null; knob.style.transform = ""; });
}

$("restart").addEventListener("click", restart);
function tar(files) {
  const text = new TextEncoder(), parts = [];
  for (const [name, data] of files) {
    const head = new Uint8Array(512), put = (value, at) => head.set(text.encode(value), at);
    put(name, 0);
    put("0000644\0", 100);
    put("0000000\0", 108);
    put("0000000\0", 116);
    put(data.length.toString(8).padStart(11, "0") + "\0", 124);
    put("00000000000\0", 136);
    put("        ", 148);
    put("0", 156);
    put("ustar\0" + "00", 257);
    put(head.reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, "0") + "\0 ", 148);
    parts.push(head, data, new Uint8Array((512 - data.length % 512) % 512));
  }
  parts.push(new Uint8Array(1024));
  return new Blob(parts, { type: "application/x-tar" });
}

// Replay the last seconds of the log at the video model's frame size: the draft, and the same frames as object ids.
async function clip(limit = WINDOW, onStep = () => {}) {
  const count = Math.floor((Math.min(log.length, limit) - 5) / 17) * 17 + 5;
  if (count < 5) return null;
  const rows = log.slice(-count), files = [], shots = [];
  const grab = type => new Promise(done => view.toBlob(async blob => done(new Uint8Array(await blob.arrayBuffer())), type, 0.92));
  running = false;
  cancelAnimationFrame(handle);
  handle = 0;
  stage.resize(CLIP[0], CLIP[1], 1);
  stage.settled = false;
  for (let i = 0; i < count; i++) {
    stage.update(pose(rows, i, state.goal), { yaw: rows[i][8] }, 1 / FPS, i / FPS);
    stage.render();
    files.push([`draft/${String(i).padStart(4, "0")}.jpg`, await grab("image/jpeg")]);
    stage.ids(true);
    stage.render();
    files.push([`ids/${String(i).padStart(4, "0")}.png`, await grab("image/png")]);
    stage.ids(false);
    shots.push({ eye: stage.camera.position.toArray(), look: stage.look.toArray() });
    onStep((i + 1) / count);
  }
  const columns = ["tick", "pusher_x", "pusher_y", "pusher_face", "gait", "t_x", "t_y", "t_angle", "camera_yaw", "ahead", "side", "run"].slice(0, rows[0].length);
  const note = { fps: FPS, size: CLIP, frames: count, fov: stage.camera.fov, ids: { pusher: "red", t: "green" }, t_outline: T.outline, t_height: T.height, goal: state.goal, columns, rows, camera: shots };
  files.push(["clip.json", new TextEncoder().encode(JSON.stringify(note))]);
  fit();
  stage.settled = false;
  running = true;
  wake();
  return tar(files);
}

const save = $("save");
save.addEventListener("click", async () => {
  const label = save.textContent;
  save.disabled = true;
  const file = await clip(WINDOW, done => { save.textContent = `Saving ${Math.round(done * 100)}%`; });
  save.textContent = label;
  save.disabled = false;
  if (!file) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "clip.tar";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

// The film is the clock of a replay: the board and the code draft follow it.
// Step the stage through the log one frame at a time, as the export did, so both pictures show the same state.
function follow() {
  const frame = Math.min(replay.rows.length - 1, Math.floor(film.currentTime * replay.fps + 0.001));
  if (frame < at) { at = -1; stage.settled = false; }
  while (at < frame) {
    at++;
    stage.update(pose(replay.rows, at, replay.goal), { yaw: replay.rows[at][8] }, 1 / replay.fps, at / replay.fps);
  }
  return pose(replay.rows, at, replay.goal);
}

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

function show(style) {
  const match = Object.values(style && painted[style].match || {});
  facts(style && painted[style].facts);
  film.hidden = !style;
  $("match").hidden = !match.length;
  $("outMatch").textContent = match.length ? `${Math.round(match.reduce((sum, v) => sum + v, 0) / match.length * 100)}%` : "";
  for (const button of src.children) button.setAttribute("aria-pressed", String((button.dataset.style || null) === style));
}

// Every style paints the same play, so changing style keeps the moment.
async function watch(style) {
  const play = painted[style], moment = watching ? film.currentTime : 0;
  if (!play.rows) Object.assign(play, await (await fetch(play.base + "state.json")).json());
  replay = play;
  if (film.dataset.base !== play.base) {
    film.dataset.base = play.base;
    film.src = play.base + "render.mp4";
    film.currentTime = moment;
  }
  watching = true;
  at = -1;
  stage.settled = false;
  keys.clear();
  $("note").hidden = false;
  save.disabled = true;
  film.play().catch(() => {});
}

// Back to live play. Taking over starts from the state the film was showing.
function leave(takeover) {
  if (!watching) return;
  if (takeover) {
    const now = pose(replay.rows, Math.max(at, 0), replay.goal);
    state = start();
    Object.assign(state.hero, now.hero, { vx: 0, vy: 0 });
    Object.assign(state.block, now.block);
    cam.yaw = now.yaw;
    log = [];
  }
  watching = false;
  act(null);
  film.pause();
  show(null);
  $("note").hidden = true;
  save.disabled = false;
  stage.settled = false;
  last = performance.now();
  debt = 0;
}

// The draft button shows the code's picture: of the replay while one runs, of live play otherwise.
src.firstElementChild.addEventListener("click", () => show(null));
fetch("replays.json").then(reply => reply.ok ? reply.json() : {}).catch(() => ({})).then(all => {
  for (const style of all.push || []) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.style = style;
    button.textContent = style[0].toUpperCase() + style.slice(1);
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", async () => {
      await watch(style);
      show(style);
    });
    src.append(button);
    painted[style] = { base: `../media/world/push-${style}/` };
  }
  if (painted[params.get("style")]) src.querySelector(`[data-style="${params.get("style")}"]`).click();
});

// For checks from the console and from tests.
window.world = { get state() { return state; }, get log() { return log; }, get watching() { return watching; }, get frame() { return at; }, get replay() { return replay; }, cam, keys, restart, stage, clip, film, painted };
