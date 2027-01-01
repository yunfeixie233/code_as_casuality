// Skiing down a groomed run, seen through the skier's eyes. The rules of the skis and the slope, and the scripted
// skier. State in, state out: no rendering and no model call.
// Lengths are metres: x across the slope, to the skier's right, and d down the fall line. Heading 0 points straight
// down the run and grows to the right.
export const HZ = 60, FPS = 24, FRAMES = 362;
const DT = 1 / HZ, G = 9.81;

export const SKI = { edge: 0.56, roll: 2.2, air: 0.011, tuck: 0.5, glide: 0.04, plough: 5.6, least: 5, eye: 1.62 };
// The run: steep at the top, flattening into the run-out, with a safety net across its foot.
export const RUN = { wide: 19, steep: 0.27, flat: 0.035, eases: [92, 136], net: 141 };
// The line the scripted skier takes: one swing to the right and one to the left, a gate inside each.
export const LINE = { from: 25, long: 92, wide: 6.5, stop: 117 };
export const GATES = [
  { x: LINE.wide - 1.5, d: LINE.from + LINE.long / 4, side: 1, colour: "red" },
  { x: 1.5 - LINE.wide, d: LINE.from + 3 * LINE.long / 4, side: -1, colour: "blue" },
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const ease = u => (1 - Math.cos(Math.PI * clamp(u, 0, 1))) / 2;

// How steeply the run falls at d, as the tangent of its angle.
export const fall = d => RUN.steep + (RUN.flat - RUN.steep) * ease((d - RUN.eases[0]) / (RUN.eases[1] - RUN.eases[0]));

// The snow under the skis: the run's own fall, and long soft rollers the groomer left.
export function ground(x, d) {
  const [a, b] = RUN.eases, u = clamp((d - a) / (b - a), 0, 1);
  const drop = RUN.steep * Math.min(d, a) + (b - a) * (RUN.steep * u + (RUN.flat - RUN.steep) * (u - Math.sin(Math.PI * u) / Math.PI) / 2) + RUN.flat * Math.max(0, d - b);
  return -drop + 0.2 * Math.sin(d * 0.083 + 1.1) + 0.1 * Math.sin(x * 0.19 + d * 0.047);
}

export function start() {
  return { tick: 0, ski: { x: 0, d: 0, h: 0, v: 2.2, edge: 0 }, gates: 0 };
}

export function step(s, act) {
  const { ski } = s, was = ski.d;
  // Rule 1. The skis roll onto their edges only so fast.
  ski.edge += clamp(clamp(act.steer, -1, 1) * SKI.edge - ski.edge, -SKI.roll * DT, SKI.roll * DT);
  // Rule 2. An edged ski carves a turn, tighter when it is slower.
  ski.h = clamp(ski.h + G * Math.tan(ski.edge) / Math.max(ski.v, SKI.least) * DT, -1.2, 1.2);
  // Rule 3. The slope pulls along the fall line. The air holds back, less in a tuck; the snow holds back, most in a snowplough.
  const steep = Math.atan(fall(ski.d)), pull = G * Math.sin(steep) * Math.cos(ski.h);
  const hold = SKI.air * (1 - SKI.tuck * act.tuck) * ski.v * ski.v + G * Math.cos(steep) * SKI.glide + SKI.plough * act.brake;
  ski.v = Math.max(0, ski.v + (pull - hold) * DT);
  ski.x += Math.sin(ski.h) * ski.v * DT;
  ski.d += Math.cos(ski.h) * ski.v * DT;
  // Rule 4. A gate is taken by passing it on its outer side.
  const gate = GATES[s.gates];
  if (gate && was < gate.d && ski.d >= gate.d && (ski.x - gate.x) * gate.side > 0) s.gates++;
  s.tick++;
  return s;
}

const line = d => { const u = (d - LINE.from) / LINE.long; return u <= 0 || u >= 1 ? 0 : LINE.wide * Math.sin(2 * Math.PI * u); };

// The scripted skier: tuck on the straight, steer for a point a little ahead on the line, and plough to a stop at the foot.
export function skier(s) {
  const { ski } = s, look = 7 + ski.v * 0.45;
  const aim = Math.atan2(line(ski.d + look) - ski.x, look), steer = clamp((aim - ski.h) * 3.2, -1, 1);
  const stopping = ski.d > LINE.stop;
  return { steer: Math.abs(steer) < 0.12 ? 0 : steer, tuck: !stopping && ski.d < LINE.from - 9 ? 1 : 0, brake: stopping ? 1 : 0 };
}

export const COLUMNS = ["tick", "x", "d", "heading", "speed", "edge", "gates", "steer", "tuck", "brake"];

const r = v => Math.round(v * 1000) / 1000;
export const policy = skier;
export const row = (s, act) => [s.tick, r(s.ski.x), r(s.ski.d), r(s.ski.h), r(s.ski.v), r(s.ski.edge), s.gates, r(act.steer), act.tuck, act.brake];

// The whole scripted run, logged at the video frame rate.
export function episode() {
  const s = start(), rows = [];
  while (rows.length < FRAMES) {
    const act = policy(s);
    step(s, act);
    if (Math.floor(s.tick * FPS / HZ) !== Math.floor((s.tick - 1) * FPS / HZ)) rows.push(row(s, act));
  }
  return rows;
}

// What happens between two frames of a run, in words, for the video model's prompt. The gates are the code's, so
// the prompt counts them: what is not named here, the video model adds as it likes.
export function describe(rows, from, to) {
  const part = rows.slice(from, to), first = part[0], last = part[part.length - 1], kmh = v => Math.round(v * 3.6 / 5) * 5;
  const edge = part.reduce((sum, row) => sum + row[5], 0) / part.length, taken = last[6] - first[6];
  const alone = " Nothing else is on the run: no other skiers and no other gates.";
  // A stop has to be told: left to itself the video model lets the skis glide on.
  if (last[4] < 0.3) {
    return `The skier comes out of the turn, stands up, pushes the ski tails apart into a snowplough and brakes hard, powder spraying up from the edges, slower and slower from about ${kmh(first[4])} km/h down to nothing, until they stand completely still in front of an orange safety net at the foot of the run: for the last second nothing in the picture moves, the skis, the snow and the trees all stay exactly where they are.`;
  }
  if (Math.abs(edge) > 0.1) {
    const side = edge > 0 ? "right" : "left", other = edge > 0 ? "left" : "right", gate = GATES[first[6]];
    const flag = taken && gate ? ` One ${gate.colour} slalom gate stands alone in the snow; the skis pass close by it, the gate on their ${side}.` : "";
    return `The skier rolls the skis onto their ${side} edges and carves one long, smooth turn to the ${side} at about ${kmh((first[4] + last[4]) / 2)} km/h: the horizon tilts, the view swings steadily to the ${side} and the trees slide across the frame to the ${other}.${flag}${alone}`;
  }
  return `The skier pushes off and glides straight down the fall line in a low tuck, gathering speed from a slow start to about ${kmh(last[4])} km/h, the snow streaming past under the ski tips faster and faster.${alone}`;
}

export const META = {
  key: "ski",
  title: "Ski the run",
  lede: "Tuck, edge and plough. Code holds the skis, the slope and the gates; a video model paints the mountain.",
  ids: { skis: "red", gates: "green" },
  // The keys a player would hold: tuck for speed, plough to brake, edge to either side.
  keys: row => ({ W: row[8], S: row[9], A: -row[7], D: row[7] }),
  readout: row => [["Speed", `${(row[4] * 3.6).toFixed(0)} km/h`], ["Edge", `${Math.round(row[5] * 57.3) || 0}°`], ["Gates", `${row[6]} of ${GATES.length}`]],
};
