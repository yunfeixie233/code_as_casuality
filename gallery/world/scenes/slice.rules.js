// Slicing balls that are tossed into the air. The rules of the throw and of the cut, and the scripted swipes.
// State in, state out: no rendering and no model call.
// Lengths are metres in the plane the balls fly in: x to the right, y up from the grass.
export const HZ = 60, FPS = 24, FRAMES = 362;
const DT = 1 / HZ, G = 9.81;

// What the fixed camera sees of that plane: its centre and its size.
export const VIEW = { x: 0, y: 4.2, wide: 19.2, high: 11.52, back: 15, fov: 42 };
export const BLADE = { speed: 24, least: 6, reach: 0.85, part: 2.6, carry: 1.3 };
// The throws come round again after this many seconds.
export const LAP = 15;
// What can be thrown. The code picks one for every throw and gives the draft its skin, flesh and size;
// the prompt names it, and the video model paints it.
export const KINDS = [
  { name: "watermelon", many: "watermelons", skin: "#2f5f2c", flesh: "#d8414a", r: 1.3 },
  { name: "orange", many: "oranges", skin: "#e8891f", flesh: "#f4b24c", r: 0.85 },
  { name: "tomato", many: "tomatoes", skin: "#c5281f", flesh: "#dc5a44", r: 0.8 },
  { name: "red cabbage", many: "red cabbages", skin: "#66306a", flesh: "#cdb0d3", r: 1.1 },
  { name: "lemon", many: "lemons", skin: "#e5c530", flesh: "#f2e6a0", r: 0.72 },
];
export const COLOURS = KINDS.map(kind => kind.skin);

function seeded(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// The throws: when, from where, how fast, and whether the script goes for the ball.
export const THROWS = (() => {
  const rnd = seeded(5), out = [];
  const waves = [[0.5, 1], [2.2, 2], [4.3, 1], [5.6, 3], [8.2, 2], [10.0, 1], [11.2, 3]];
  for (const [t, count] of waves) {
    const mid = (rnd() - 0.5) * 7;
    for (let k = 0; k < count; k++) {
      const x = mid + (k - (count - 1) / 2) * 3.4 + (rnd() - 0.5), up = 11.6 + rnd() * 1.7;
      out.push({ t: t + k * 0.16, x, y: -0.4, vx: -x * 0.16 + (rnd() - 0.5) * 1.6, vy: up, r: KINDS[out.length % KINDS.length].r * (0.95 + rnd() * 0.1), colour: out.length % KINDS.length, spin: (rnd() - 0.5) * 5, cut: true });
    }
  }
  // Two are left alone: what is not cut comes down whole.
  out[3].cut = out[9].cut = false;
  return out;
})();
const where = (b, t) => [b.x + b.vx * (t - b.t), b.y + b.vy * (t - b.t) - G / 2 * (t - b.t) ** 2];

// The scripted swipes, planned from the throws as a player would read them: one stroke for each group of balls,
// a little after the top of their flight. Each swipe is a list of [time, x, y] that the blade passes through.
export const SWIPES = (() => {
  const groups = [];
  for (const b of THROWS) {
    if (!b.cut) continue;
    const last = groups[groups.length - 1];
    if (last && b.t - last[last.length - 1].t < 0.5) last.push(b);
    else groups.push([b]);
  }
  return groups.map((group, n) => {
    const hit = group[0].t + group[0].vy / G * 1.12, order = [...group].sort((a, b) => where(a, hit)[0] - where(b, hit)[0]);
    if (n % 2) order.reverse();
    // Meet each ball where it will be when the blade gets there.
    let times = order.map(() => hit), points = [];
    for (let pass = 0; pass < 4; pass++) {
      points = order.map((b, i) => where(b, times[i]));
      for (let i = 1; i < order.length; i++) times[i] = times[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]) / BLADE.speed;
    }
    const a = points[0], z = points[points.length - 1];
    let dx = z[0] - a[0], dy = z[1] - a[1];
    if (order.length === 1) { dx = n % 2 ? -1 : 1; dy = n % 3 === 0 ? 0.45 : -0.3; }
    const len = Math.hypot(dx, dy), run = 2.4;
    dx /= len; dy /= len;
    return [[times[0] - run / BLADE.speed, a[0] - dx * run, a[1] - dy * run], ...points.map((p, i) => [times[i], p[0], p[1]]),
      [times[times.length - 1] + run / BLADE.speed, z[0] + dx * run, z[1] + dy * run]];
  });
})();

export function start() {
  return { tick: 0, balls: [], thrown: 0, cuts: 0, blade: { x: SWIPES[0][0][1], y: SWIPES[0][0][2], down: false }, trail: [] };
}

export function step(s, act) {
  const t = s.tick * DT, was = { ...s.blade };
  // Rule 1. Balls are thrown on their own time.
  for (;;) {
    const id = s.thrown % THROWS.length, b = THROWS[id];
    if (b.t + Math.floor(s.thrown / THROWS.length) * LAP > t) break;
    s.thrown++;
    s.balls.push({ id, x: b.x, y: b.y, vx: b.vx, vy: b.vy, a: 0, w: b.spin, r: b.r, colour: b.colour, half: 0 });
  }
  // Rule 2. Everything in the air falls the same way.
  for (const b of s.balls) {
    b.vy -= G * DT;
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    b.a += b.w * DT;
  }
  // Rule 3. A blade that moves fast enough through a whole ball parts it along the stroke. The halves keep the
  // ball's motion, are pushed apart across the stroke and carried a little along it.
  s.blade = { x: act.x, y: act.y, down: act.down };
  const dx = act.x - was.x, dy = act.y - was.y, len = Math.hypot(dx, dy);
  if (act.down && was.down && len / DT >= BLADE.least) {
    const ux = dx / len, uy = dy / len;
    for (const b of [...s.balls]) {
      if (b.half) continue;
      const along = Math.max(0, Math.min(len, (b.x - was.x) * ux + (b.y - was.y) * uy));
      if (Math.hypot(was.x + ux * along - b.x, was.y + uy * along - b.y) > b.r * BLADE.reach) continue;
      const turn = Math.atan2(uy, ux);
      s.balls.splice(s.balls.indexOf(b), 1);
      for (const side of [1, -1]) s.balls.push({ ...b, half: side, a: turn, w: side * 5.5,
        vx: b.vx - uy * side * BLADE.part + ux * BLADE.carry, vy: b.vy + ux * side * BLADE.part + uy * BLADE.carry });
      s.cuts++;
    }
  }
  s.trail = act.down ? [...s.trail.slice(-7), [act.x, act.y]] : [];
  // Rule 4. What falls back into the grass is gone.
  s.balls = s.balls.filter(b => b.y > -1.2 || b.vy > 0);
  s.tick++;
  return s;
}

// The scripted hand: follow the planned strokes, and wait at the start of the next one in between.
export function hand(s) {
  const t = s.tick * DT;
  for (const swipe of SWIPES) {
    const end = swipe[swipe.length - 1][0];
    if (t > end) continue;
    if (t < swipe[0][0]) return { x: swipe[0][1], y: swipe[0][2], down: false };
    for (let i = 1; i < swipe.length; i++) {
      const [t0, x0, y0] = swipe[i - 1], [t1, x1, y1] = swipe[i];
      if (t > t1) continue;
      const u = (t - t0) / (t1 - t0);
      return { x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u, down: true };
    }
  }
  return { x: s.blade.x, y: s.blade.y, down: false };
}

export const COLUMNS = ["tick", "blade_x", "blade_y", "blade_down", "cuts", "balls", "trail"];
export const BALL = ["id", "half", "x", "y", "angle", "radius", "colour", "vx", "vy"];

const r = v => Math.round(v * 1000) / 1000;
export const policy = hand;
export const row = s => [s.tick, r(s.blade.x), r(s.blade.y), +s.blade.down, s.cuts,
  s.balls.map(b => [b.id, b.half, r(b.x), r(b.y), r(b.a), b.r, b.colour, r(b.vx), r(b.vy)]), s.trail.map(([x, y]) => [r(x), r(y)])];

// The whole scripted play, logged at the video frame rate.
export function episode() {
  const s = start(), rows = [];
  while (rows.length < FRAMES) {
    step(s, policy(s));
    if (Math.floor(s.tick * FPS / HZ) !== Math.floor((s.tick - 1) * FPS / HZ)) rows.push(row(s));
  }
  return rows;
}

// "a watermelon, two oranges and a lemon", in the order they come.
const NUMBER = ["no", "one", "two", "three", "four", "five", "six"];
function listed(ids, one) {
  const tally = new Map();
  for (const id of ids) tally.set(THROWS[id].colour, (tally.get(THROWS[id].colour) || 0) + 1);
  const parts = [...tally].map(([kind, n]) => n > 1 ? `${NUMBER[n] || n} ${KINDS[kind].many}` : `${one || (/^[aeiou]/.test(KINDS[kind].name) ? "an" : "a")} ${KINDS[kind].name}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
}

// What happens between two frames of a play, in words, for the video model's prompt: which fruit and vegetables
// fly, wave by wave as they are thrown, and which of them the blade leaves alone.
export function describe(rows, from, to) {
  const seen = [], cut = new Set(), parted = new Set();
  rows.forEach((row, at) => {
    for (const [id, half] of row[5]) {
      if (half) cut.add(id);
      if (at < from || at >= to) continue;
      if (!seen.includes(id)) seen.push(id);
      if (half) parted.add(id);
    }
  });
  if (!seen.length) return "Nothing is in the air yet.";
  const waves = [];
  for (const id of seen) {
    const last = waves[waves.length - 1];
    if (last && THROWS[id].t - THROWS[last[last.length - 1]].t < 0.5) last.push(id);
    else waves.push([id]);
  }
  // Told all at once, the model throws them all at once.
  const order = waves.map((wave, i) => `${i ? "then" : waves.length > 1 ? "first" : "only"} ${listed(wave)}${wave.length > 1 ? " together" : ""}`).join(", ");
  const fly = `Only a few are in the air at any moment: ${order}. Nothing else flies.`, spared = seen.filter(id => !cut.has(id));
  if (!parted.size) return `${fly} They rise and fall untouched.`;
  // No knife and no hand are named: the model would paint them.
  const stroke = "cut cleanly in two in mid-air by a stroke too fast to see";
  const after = "The halves show their fresh wet insides, spin apart and fall.";
  if (!spared.length) return `${fly} Each is ${stroke}. ${after}`;
  return `${fly} Each is ${stroke}, except ${listed(spared, "one")}, which ${spared.length > 1 ? "fall" : "falls"} back whole. ${after}`;
}

export const META = {
  key: "slice",
  title: "Slice what is thrown",
  lede: "A swipe, not a direction. Code throws every fruit on an arc and parts it under a fast stroke; a video model paints the rest.",
  ids: { balls: "red", halves: "green" },
  // Where the blade is on the picture, from 0 to 1 across and down.
  pointer: row => row[3] ? [0.5 + (row[1] - VIEW.x) / VIEW.wide, 0.5 - (row[2] - VIEW.y) / VIEW.high] : null,
  readout: row => [["In the air", `${row[5].filter(b => !b[1]).length} whole, ${row[5].filter(b => b[1]).length} halves`], ["Cut", `${row[4]}`], ["Blade", row[3] ? "down" : "up"]],
};

// The same plane, flat: every ball with the arc it is on, and the stroke of the blade.
export function board(g, size, row) {
  const k = size / VIEW.wide, px = x => size / 2 + (x - VIEW.x) * k, py = y => size / 2 - (y - VIEW.y) * k;
  g.fillStyle = "#e9f3fd";
  g.fillRect(0, 0, size, size);
  g.fillStyle = "#cfe5b4";
  g.fillRect(0, py(0), size, size);
  for (const [, half, x, y, a, r, colour, vx, vy] of row[5]) {
    g.strokeStyle = "rgba(60,70,90,.35)";
    g.lineWidth = 1.2;
    g.setLineDash([3, 4]);
    g.beginPath();
    for (let t = 0; t < 2.6; t += 0.08) {
      const ax = x + vx * t, ay = y + vy * t - G / 2 * t * t;
      t ? g.lineTo(px(ax), py(ay)) : g.moveTo(px(ax), py(ay));
      if (ay < 0) break;
    }
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = COLOURS[colour];
    g.beginPath();
    if (half) g.arc(px(x), py(y), r * k, -a + (half > 0 ? Math.PI : 0), -a + (half > 0 ? 2 * Math.PI : Math.PI));
    else g.arc(px(x), py(y), r * k, 0, 6.2832);
    g.fill();
  }
  if (row[6].length > 1) {
    g.strokeStyle = "#1d1d1f";
    g.lineWidth = 3;
    g.lineCap = "round";
    g.beginPath();
    row[6].forEach(([x, y], i) => i ? g.lineTo(px(x), py(y)) : g.moveTo(px(x), py(y)));
    g.stroke();
  }
}
