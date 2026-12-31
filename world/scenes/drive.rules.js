// Driving through a small town. The rules of the car and of the traffic light, and the scripted driver.
// State in, state out: no rendering and no model call.
// Lengths are metres, x east and y south as on the map, heading 0 east and growing clockwise.
export const HZ = 60, FPS = 24, FRAMES = 362;
const DT = 1 / HZ;

export const CAR = { base: 2.6, long: 4.2, wide: 1.8, steer: 0.55, turn: 2.4, gas: 4.4, brake: 8.5, drag: 0.035, top: 13.5, grip: 6.5 };
export const TOWN = { pitch: 50, half: 5, walk: 3, lane: 1.9, cols: [-1, 0, 1, 2, 3], rows: [-1, 0, 1, 2] };
// The light stands at the second crossing and faces the car as it comes down from the north.
export const LIGHT = { x: 50 - TOWN.half - 2.2, y: 43.6, stop: 42.6, green: 11.4 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

function seeded(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// The way through town: east, right at the first crossing, down to the light, left there and on.
function route() {
  const stops = [[14, TOWN.lane], [50 - TOWN.lane, TOWN.lane, 6.5], [50 - TOWN.lane, 50 + TOWN.lane, 9], [146, 50 + TOWN.lane]];
  const line = [];
  const walk = (from, to) => {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.max(1, Math.round(len / 0.5));
    for (let i = line.length ? 1 : 0; i <= n; i++) line.push([from[0] + (to[0] - from[0]) * i / n, from[1] + (to[1] - from[1]) * i / n]);
  };
  let at = stops[0];
  for (let i = 1; i < stops.length; i++) {
    const [x, y, r] = stops[i], next = stops[i + 1];
    if (!next) { walk(at, [x, y]); break; }
    const a = Math.atan2(y - at[1], x - at[0]), b = Math.atan2(next[1] - y, next[0] - x), turn = wrap(b - a);
    const cut = r * Math.tan(Math.abs(turn) / 2), side = Math.sign(turn);
    const enter = [x - Math.cos(a) * cut, y - Math.sin(a) * cut], cx = enter[0] - Math.sin(a) * r * side, cy = enter[1] + Math.cos(a) * r * side;
    walk(at, enter);
    const n = Math.max(2, Math.round(Math.abs(turn) * r / 0.5));
    for (let k = 1; k <= n; k++) {
      const t = a + turn * k / n;
      line.push([cx + Math.sin(t) * r * side, cy - Math.cos(t) * r * side]);
    }
    at = line[line.length - 1];
  }
  // How sharply the way bends at each point, for the driver to slow down in time.
  const bend = line.map((p, i) => {
    const a = line[Math.max(0, i - 2)], b = line[Math.min(line.length - 1, i + 2)];
    const before = Math.atan2(p[1] - a[1], p[0] - a[0]), after = Math.atan2(b[1] - p[1], b[0] - p[0]);
    const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return i < 2 || i > line.length - 3 || !span ? 0 : Math.abs(wrap(after - before)) / (span / 2);
  });
  return { line, bend };
}
export const ROUTE = route();

// Houses fill the blocks between the streets. Each is [x, y, width, depth, height, colour index].
export const HOUSES = (() => {
  const rnd = seeded(7), out = [];
  for (const i of TOWN.cols.slice(0, -1)) for (const j of TOWN.rows.slice(0, -1)) {
    const x0 = i * TOWN.pitch + TOWN.half + TOWN.walk, y0 = j * TOWN.pitch + TOWN.half + TOWN.walk, room = TOWN.pitch - 2 * (TOWN.half + TOWN.walk);
    for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) {
      const w = room / 2 - 2 - rnd() * 3, d = room / 2 - 2 - rnd() * 3;
      out.push([x0 + u * room / 2 + (room / 2 - w) / 2, y0 + v * room / 2 + (room / 2 - d) / 2, w, d, 7 + Math.floor(rnd() * 4) * 3.5, Math.floor(rnd() * 5)]);
    }
  }
  return out;
})();

// A tree stands at every corner of every block, each [x, y, size].
export const TREES = (() => {
  const rnd = seeded(3), out = [];
  for (const i of TOWN.cols.slice(0, -1)) for (const j of TOWN.rows.slice(0, -1)) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5]]) {
    const inset = TOWN.half + 1.5, room = TOWN.pitch - 2 * inset;
    out.push([i * TOWN.pitch + inset + u * room, j * TOWN.pitch + inset + v * room, 0.8 + 0.4 * rnd()]);
  }
  return out;
})();

export function start() {
  const [x, y] = ROUTE.line[0];
  return { tick: 0, car: { x, y, h: 0, v: 0, steer: 0 }, light: "red", at: 0 };
}

export function step(s, act) {
  const { car } = s;
  // Rule 1. The wheel turns no faster than a hand can turn it.
  car.steer += clamp(clamp(act.steer, -1, 1) * CAR.steer - car.steer, -CAR.turn * DT, CAR.turn * DT);
  // Rule 2. The engine pushes, the brake and the air hold back. The car never rolls backwards.
  const pull = clamp(act.gas, 0, 1) * CAR.gas * (1 - car.v / (CAR.top * 1.25)) - clamp(act.brake, 0, 1) * CAR.brake - CAR.drag * car.v - (car.v > 0 ? 0.15 : 0);
  car.v = Math.max(0, car.v + pull * DT);
  // Rule 3. The car turns about its rear axle, as tightly as the front wheels point and no tighter than the tyres hold.
  const want = Math.tan(car.steer) / CAR.base, hold = CAR.grip / Math.max(car.v * car.v, 1e-6);
  car.h = wrap(car.h + car.v * clamp(want, -hold, hold) * DT);
  car.x += Math.cos(car.h) * car.v * DT;
  car.y += Math.sin(car.h) * car.v * DT;
  // Rule 4. The light keeps its own time: red at first, then twelve seconds of green in every twenty.
  s.tick++;
  const since = s.tick / HZ - LIGHT.green;
  s.light = since >= 0 && since % 20 < 12 ? "green" : "red";
  return s;
}

// The scripted driver: aim at a point ahead on the way, slow down before bends and before a red light.
export function driver(s) {
  const { car } = s, { line, bend } = ROUTE;
  while (s.at < line.length - 1 && Math.hypot(line[s.at + 1][0] - car.x, line[s.at + 1][1] - car.y) <= Math.hypot(line[s.at][0] - car.x, line[s.at][1] - car.y)) s.at++;
  const reach = 3.6 + 0.42 * car.v, aim = line[Math.min(line.length - 1, s.at + Math.round(reach / 0.5))];
  const off = wrap(Math.atan2(aim[1] - car.y, aim[0] - car.x) - car.h);
  const steer = clamp(Math.atan2(2 * CAR.base * Math.sin(off), reach) / CAR.steer, -1, 1);
  let pace = CAR.top;
  for (let k = 0; k < 90 && s.at + k < line.length; k++) {
    const b = bend[s.at + k];
    if (b > 0.01) pace = Math.min(pace, Math.sqrt(3.6 / b + 2 * 3.6 * k * 0.5));
  }
  const gap = LIGHT.stop - car.y - CAR.long / 2, facing = Math.abs(car.h - Math.PI / 2) < 0.4 && Math.abs(car.x - (50 - TOWN.lane)) < 2;
  const held = s.light === "red" && facing && gap > -1;
  if (held) pace = Math.min(pace, Math.sqrt(2 * 3.4 * Math.max(0, gap - 0.4)));
  if (s.at >= line.length - 8) pace = 0;
  const lag = pace - car.v;
  return { steer, gas: clamp(lag * 0.9, 0, 1), brake: pace < 0.2 && car.v < 0.6 ? 1 : clamp(-lag * 0.55, 0, 1) };
}

export const COLUMNS = ["tick", "car_x", "car_y", "car_heading", "speed", "wheel", "light", "gas", "brake", "steer"];

const r = v => Math.round(v * 1000) / 1000;
export const policy = driver;
export const row = (s, act) => [s.tick, r(s.car.x), r(s.car.y), r(s.car.h), r(s.car.v), r(s.car.steer), s.light, r(act.gas), r(act.brake), r(act.steer)];

// The whole scripted play, logged at the video frame rate.
export function episode() {
  const s = start(), rows = [];
  while (rows.length < FRAMES) {
    const act = policy(s);
    step(s, act);
    if (Math.floor(s.tick * FPS / HZ) !== Math.floor((s.tick - 1) * FPS / HZ)) rows.push(row(s, act));
  }
  return rows;
}

// What happens between two frames of a play, in words, for the video model's prompt. The light is left out:
// the code draws it, and a prompt that names one gets more of them painted.
export function describe(rows, from, to) {
  const part = rows.slice(from, to), first = part[0], last = part[part.length - 1], turn = wrap(last[3] - first[3]);
  const still = part.filter(row => row[4] < 0.3).length / part.length, side = Math.abs(turn) > 0.6 ? turn > 0 ? "right" : "left" : "";
  if (still > 0.8) return "The car stands still before the crossing, engine idling.";
  // The pace is told too: left to itself the video model drives as fast as it likes, and a new stretch at a new speed.
  const top = Math.max(...part.map(row => row[4])), pace = top < 4 ? "at a crawl" : top < 11 ? "slowly, at an easy town speed" : "at a steady speed";
  // A turn is told with what the camera sees of it: at a high noise level the words carry it as much as the draft.
  const round = side && `steers ${side} round the corner into the cross street, its side turned to the camera for a moment before the camera swings round behind it, and rolls on down the new street ${pace}`;
  if (first[4] < 1.5 && last[4] > 2) return side ? `The car pulls away gently from a standstill, ${round}.` : `The car pulls away gently from a standstill and gathers speed little by little, never fast.`;
  if (last[4] < 0.3) return `The car drives down the street ${pace}, brakes smoothly and comes to a stop before the crossing.`;
  if (still > 0) return `The car drives down the street ${pace}, and brakes with its brake lights on until it stands completely still in front of the crossing: for two full seconds nothing in the picture moves, the car, the road and the houses all stay exactly where they are. Then it pulls away again gently${side ? `, then ${round}` : ""}.`;
  if (side) return `The car slows to a crawl at a junction, ${round}.`;
  return `The car drives straight down the street ${pace}.`;
}

export const META = {
  key: "drive",
  title: "Drive through town",
  lede: "Gas, brake and wheel. Code holds the car and the traffic light; a video model paints the town.",
  ids: { car: "red", light: "green" },
  // The keys a player would hold: gas, brake, and the wheel to either side.
  keys: row => ({ W: row[7], S: row[8], A: -row[9], D: row[9] }),
  readout: row => [["Speed", `${(row[4] * 3.6).toFixed(0)} km/h`], ["Wheel", `${Math.round(row[5] * 57.3) || 0}°`], ["Light", row[6]]],
};

// The town from above, with the way, the light and the car.
export function board(g, size, row) {
  const span = 232, cx = 52, cy = 25, k = size / span, px = x => (x - cx) * k + size / 2, py = y => (y - cy) * k + size / 2;
  g.fillStyle = "#dfeccc";
  g.fillRect(0, 0, size, size);
  g.fillStyle = "#b9bec6";
  for (const i of TOWN.cols) g.fillRect(px(i * TOWN.pitch - TOWN.half), 0, 2 * TOWN.half * k, size);
  for (const j of TOWN.rows) g.fillRect(0, py(j * TOWN.pitch - TOWN.half), size, 2 * TOWN.half * k);
  g.fillStyle = "#f3efe6";
  for (const [x, y, w, d] of HOUSES) g.fillRect(px(x), py(y), w * k, d * k);
  g.strokeStyle = "rgba(255,255,255,.9)";
  g.lineWidth = Math.max(1.5, 0.9 * k);
  g.setLineDash([5 * k, 4 * k]);
  g.beginPath();
  ROUTE.line.forEach(([x, y], i) => i ? g.lineTo(px(x), py(y)) : g.moveTo(px(x), py(y)));
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = row[6] === "green" ? "#1f9d55" : "#e5484d";
  g.beginPath();
  g.arc(px(LIGHT.x), py(LIGHT.y), 3.4 * k, 0, 6.2832);
  g.fill();
  g.save();
  g.translate(px(row[1]), py(row[2]));
  g.rotate(row[3]);
  g.fillStyle = "#e5484d";
  g.beginPath();
  g.roundRect(-3.6 * k, -2.2 * k, 7.2 * k, 4.4 * k, 1.4 * k);
  g.fill();
  g.fillStyle = "#fff";
  g.fillRect(1.2 * k, -1.5 * k, 1.5 * k, 3 * k);
  g.restore();
}
