// Pushing the T across a meadow. The rules, written once. State in, state out: no rendering and no model call.
// Lengths are metres, angles radians, x east and y south, as on the map.
export const HZ = 60, FPS = 24, FRAMES = 362;
const DT = 1 / HZ;

export const FIELD = 20;
export const HERO = { r: 0.42, m: 1.4, walk: 2.6, run: 5.4, push: 1.5, accel: 26, turn: 11 };

const BAR = [8, 2.2], STEM = [2.2, 6];

function shapeOfT() {
  const areas = [BAR[0] * BAR[1], STEM[0] * STEM[1]];
  const below = (BAR[1] + STEM[1]) / 2;
  const com = areas[1] * below / (areas[0] + areas[1]);
  // Each box is [centre x, centre y, half width, half depth] about the centre of mass.
  const boxes = [[0, -com, BAR[0] / 2, BAR[1] / 2], [0, below - com, STEM[0] / 2, STEM[1] / 2]];
  const m = 9;
  const density = m / (areas[0] + areas[1]);
  const I = boxes.reduce((sum, [, cy, hw, hd], i) => sum + density * areas[i] * ((hw * hw + hd * hd) / 3 + cy * cy), 0);
  const top = -com - BAR[1] / 2, neck = -com + BAR[1] / 2, foot = below - com + STEM[1] / 2;
  const outline = [[-BAR[0] / 2, top], [BAR[0] / 2, top], [BAR[0] / 2, neck], [STEM[0] / 2, neck],
    [STEM[0] / 2, foot], [-STEM[0] / 2, foot], [-STEM[0] / 2, neck], [-BAR[0] / 2, neck]];
  // slide and spin are what the grass takes away each second; grip is the friction against the hero.
  return { boxes, outline, m, I, slide: 2, spin: 0.6, grip: 0.35, reach: Math.hypot(BAR[0] / 2, foot), height: 2.1 };
}
export const T = shapeOfT();

export const GOAL = { near: 0.6, turn: 0.16 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Where the T should end up.
export const TARGET = { x: 6.5, y: -6.5, a: -0.95 };

// The camera stands still, high at the south end of the field, and looks north at a spot on the grass, so the
// picture lies as the map does: east is right and north is away. What moves in the picture is what the code
// moved, and ahead and aside mean the same for the whole play.
export const VIEW = { yaw: Math.PI, back: 17.5, high: 7.5, at: [5, -2.5] };

// Trees stand outside the meadow, each [x, y, size]. They are what tells a walk from a turn of the view.
export const TREES = (() => {
  let seed = 11;
  const rnd = () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  return Array.from({ length: 30 }, (_, i) => {
    const a = (i + 0.2 + 0.6 * rnd()) * 2 * Math.PI / 30, far = 34 + 30 * rnd() * rnd();
    return [Math.cos(a) * far, Math.sin(a) * far, 0.8 + 0.5 * rnd()];
  });
})();

export function start() {
  return {
    tick: 0,
    hero: { x: -2, y: 4, vx: 0, vy: 0, face: -0.9, gait: "rest" },
    block: { x: 3.5, y: -2.5, a: -0.45, vx: 0, vy: 0, w: 0 },
    goal: { ...TARGET },
    contact: null, off: 0, skew: 0, reached: false,
  };
}

// Where the hero overlaps one box of the T: the contact normal, its lever arm about the T, and the depth.
function touch(hero, block, [cx, cy, hw, hd]) {
  const c = Math.cos(block.a), s = Math.sin(block.a);
  const dx = hero.x - block.x, dy = hero.y - block.y;
  const lx = c * dx + s * dy - cx, ly = -s * dx + c * dy - cy;
  let qx = clamp(lx, -hw, hw), qy = clamp(ly, -hd, hd);
  let nx = lx - qx, ny = ly - qy, gap = Math.hypot(nx, ny);
  if (gap >= HERO.r) return null;
  if (gap < 1e-6) {
    // The centre is inside the box. Leave through the nearest face.
    const ex = hw - Math.abs(lx), ey = hd - Math.abs(ly);
    if (ex < ey) { nx = Math.sign(lx) || 1; ny = 0; qx = nx * hw; gap = -ex; }
    else { nx = 0; ny = Math.sign(ly) || 1; qy = ny * hd; gap = -ey; }
  } else { nx /= gap; ny /= gap; }
  const px = qx + cx, py = qy + cy;
  return { nx: c * nx - s * ny, ny: s * nx + c * ny, rx: c * px - s * py, ry: s * px + c * py, depth: HERO.r - gap };
}

function impulse(hero, block, k, x, y, j) {
  hero.vx += x * j / HERO.m;
  hero.vy += y * j / HERO.m;
  block.vx -= x * j / T.m;
  block.vy -= y * j / T.m;
  block.w -= (k.rx * y - k.ry * x) * j / T.I;
}

function closing(hero, block, k, x, y) {
  return (hero.vx - block.vx + block.w * k.ry) * x + (hero.vy - block.vy - block.w * k.rx) * y;
}

function shove(hero, block, k) {
  // The hero gives way. The T moves only through what the hero's momentum hands over.
  hero.x += k.nx * k.depth;
  hero.y += k.ny * k.depth;
  const vn = closing(hero, block, k, k.nx, k.ny);
  if (vn >= 0) return;
  const rn = k.rx * k.ny - k.ry * k.nx;
  const j = -vn / (1 / HERO.m + 1 / T.m + rn * rn / T.I);
  impulse(hero, block, k, k.nx, k.ny, j);
  const tx = -k.ny, ty = k.nx, rt = k.rx * ty - k.ry * tx;
  const rub = clamp(-closing(hero, block, k, tx, ty) / (1 / HERO.m + 1 / T.m + rt * rt / T.I), -T.grip * j, T.grip * j);
  impulse(hero, block, k, tx, ty, rub);
}

// One tick. cmd is { x, y, run }: where the player points in the world, at most unit length.
export function step(s, cmd) {
  const { hero, block, goal } = s;

  // Rule 1. The hero walks where the player points, and slows down when leaning on the T.
  const leaning = !!s.contact && cmd.x * s.contact.nx + cmd.y * s.contact.ny < -0.25;
  const top = leaning ? HERO.push : cmd.run ? HERO.run : HERO.walk;
  const ax = cmd.x * top - hero.vx, ay = cmd.y * top - hero.vy;
  const gain = Math.min(1, HERO.accel * DT / (Math.hypot(ax, ay) || 1));
  hero.vx += ax * gain;
  hero.vy += ay * gain;
  if (cmd.x || cmd.y) hero.face += wrap(Math.atan2(cmd.y, cmd.x) - hero.face) * Math.min(1, HERO.turn * DT);

  // Rule 2. Where the hero meets the T, push along the contact normal and rub along its side.
  s.contact = null;
  for (const box of T.boxes) {
    const k = touch(hero, block, box);
    if (!k) continue;
    shove(hero, block, k);
    s.contact = k;
  }

  // Rule 3. Grass holds the T. Sliding and turning lose speed every tick, then stop.
  const speed = Math.hypot(block.vx, block.vy), cut = T.slide * DT;
  const keep = speed <= cut ? 0 : 1 - cut / speed;
  block.vx *= keep;
  block.vy *= keep;
  block.w = Math.abs(block.w) <= T.spin * DT ? 0 : block.w - Math.sign(block.w) * T.spin * DT;

  // Rule 4. Move. Nothing leaves the meadow.
  hero.x += hero.vx * DT;
  hero.y += hero.vy * DT;
  block.x += block.vx * DT;
  block.y += block.vy * DT;
  block.a = wrap(block.a + block.w * DT);
  for (const [body, limit] of [[hero, FIELD], [block, FIELD - T.reach]]) {
    const far = Math.hypot(body.x, body.y);
    if (far <= limit) continue;
    const ux = body.x / far, uy = body.y / far, out = Math.max(0, body.vx * ux + body.vy * uy);
    body.x = ux * limit;
    body.y = uy * limit;
    body.vx -= ux * out;
    body.vy -= uy * out;
  }

  // Rule 5. The T has arrived when it lies on the outline.
  s.off = Math.hypot(block.x - goal.x, block.y - goal.y);
  s.skew = Math.abs(wrap(block.a - goal.a));
  s.reached = s.off < GOAL.near && s.skew < GOAL.turn;

  const pace = Math.hypot(hero.vx, hero.vy);
  hero.gait = leaning ? "push" : pace > HERO.walk + 0.4 ? "run" : pace > 0.2 ? "walk" : "rest";
  s.tick++;
  return s;
}

export const COLUMNS = ["tick", "pusher_x", "pusher_y", "pusher_face", "gait", "t_x", "t_y", "t_angle", "camera_yaw", "ahead", "side", "run"];

// The scripted play is planned ahead by tools/world_push_plan.mjs, which tries every push in these rules first.
export const episode = async () => (await (await fetch(new URL("push.play.json", import.meta.url))).json()).rows.slice(0, FRAMES);

const reached = row => Math.hypot(row[5] - TARGET.x, row[6] - TARGET.y) < GOAL.near && Math.abs(wrap(row[7] - TARGET.a)) < GOAL.turn;

// The view stands still, so left and right in the picture never change and the prompt can say them.
const AHEAD = [Math.sin(VIEW.yaw), Math.cos(VIEW.yaw)];
const across = (dx, dy) => dy * AHEAD[0] - dx * AHEAD[1], away = (dx, dy) => dx * AHEAD[0] + dy * AHEAD[1];
const hand = (dx, dy) => across(dx, dy) > 0 ? "right" : "left";
// Which part of the block a point beside it is at, as the picture shows it.
const part = (dx, dy) => Math.abs(across(dx, dy)) > 0.6 * Math.abs(away(dx, dy)) ? `${hand(dx, dy)}-hand end of the block`
  : away(dx, dy) < 0 ? "side of the block nearest the camera" : "far side of the block";

// What happens between two frames of a play, in words, for the video model's prompt: what the pusher does, in
// the order it is done and with the side of the picture it is done on, and what the block does under it.
export function describe(rows, from, to) {
  const rows_ = rows.slice(from, to), first = rows_[0], last = rows_[rows_.length - 1], runs = [];
  rows_.forEach((row, i) => {
    const does = row[4] === "run" ? "walk" : row[4], run = runs[runs.length - 1];
    if (run && run.does === does) run.to = i;
    else runs.push({ does, from: i, to: i });
  });
  // A third of a second or less is not worth a word, and neither is standing about before something happens.
  const told = runs.filter(run => run.to - run.from >= 7).filter((run, i, all) => run.does !== "rest" || i === all.length - 1)
    .filter((run, i, all) => !i || run.does !== all[i - 1].does);
  const far = Math.hypot(first[1] - first[5], first[2] - first[6]) > T.reach + 1.5;
  let stood = null;
  const words = told.map((run, i) => {
    const a = rows_[run.from], b = rows_[run.to];
    if (run.does === "push") {
      const at = part(a[1] - a[5], a[2] - a[6]), there = at === stood ? "it there" : `the ${at}`;
      return `leans against ${there} with both arms and pushes the block to the ${hand(b[5] - a[5], b[6] - a[6])}`;
    }
    if (run.does === "rest") return "lets go and stands still beside the block";
    if (i === 0 && far) return `walks up to the block from the ${hand(a[1] - a[5], a[2] - a[6])}`;
    stood = part(b[1] - b[5], b[2] - b[6]);
    return `walks round to the ${stood}`;
  });
  const dx = last[5] - first[5], dy = last[6] - first[6], slid = Math.hypot(dx, dy) > 0.15, spun = Math.abs(wrap(last[7] - first[7])) > 0.05;
  const pushed = told.some(run => run.does === "push");
  const block = slid && pushed ? `The heavy block slides slowly to the ${hand(dx, dy)} across the grass${spun ? " and turns as it goes" : ""}, always away from the person pushing it.`
    : slid ? `The block slides a little further to the ${hand(dx, dy)} and comes to rest.` : spun ? "The heavy block turns slowly on the grass." : "The block stays where it is.";
  return `The {who} ${words.join(", then ") || "stands still beside the block"}. ${block}`;
}

export const META = {
  key: "push",
  title: "Push the T",
  lede: "Walk and lean. Code slides and turns the T under the pusher's weight; a video model paints the field.",
  ids: { pusher: "red", t: "green", goal: "blue" },
  // The keys a player would hold: walk ahead or back, step aside, run.
  keys: row => ({ W: row[9], S: -row[9], A: -row[10], D: row[10], more: [["Run", row[11]]] }),
  readout: row => {
    const f = v => (Math.abs(v) < 0.05 ? 0 : v).toFixed(1), deg = a => Math.round(a * 180 / Math.PI);
    return [["Pusher", row[4]], ["T", `${f(row[5])}, ${f(row[6])}, ${deg(row[7])}°`],
      ["To target", reached(row) ? "on target" : `${f(Math.hypot(row[5] - TARGET.x, row[6] - TARGET.y))} m, ${deg(Math.abs(wrap(row[7] - TARGET.a)))}°`]];
  },
};

function trace(g, x, y, a, k) {
  g.save();
  g.translate(x * k, y * k);
  g.rotate(a);
  g.beginPath();
  for (const [px, py] of T.outline) g.lineTo(px * k, py * k);
  g.closePath();
  g.restore();
}

// The global state as the classic board: grey T, blue pusher, green target, and where the view looks.
export function board(g, size, row) {
  const k = size / (2 * FIELD + 2);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, size, size);
  g.save();
  g.translate(size / 2, size / 2);
  g.beginPath();
  g.arc(0, 0, FIELD * k, 0, 2 * Math.PI);
  g.strokeStyle = "#d2d2d7";
  g.lineWidth = 1;
  g.stroke();
  trace(g, TARGET.x, TARGET.y, TARGET.a, k);
  g.fillStyle = reached(row) ? "#4cd27a" : "#90ee90";
  g.fill();
  trace(g, row[5], row[6], row[7], k);
  g.fillStyle = "#778899";
  g.fill();
  const hx = row[1] * k, hy = row[2] * k, aim = Math.atan2(Math.cos(row[8]), Math.sin(row[8]));
  g.beginPath();
  g.moveTo(hx, hy);
  g.arc(hx, hy, 7 * k, aim - 0.42, aim + 0.42);
  g.closePath();
  g.fillStyle = "rgba(65,105,225,.13)";
  g.fill();
  g.beginPath();
  g.arc(hx, hy, Math.max(HERO.r * k, 3.5), 0, 2 * Math.PI);
  g.fillStyle = "#4169e1";
  g.fill();
  g.restore();
}
