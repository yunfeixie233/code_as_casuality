// Gliding over the hills through a line of rings. The rules of the wing and of the rising air, and the scripted
// pilot. State in, state out: no rendering and no model call.
// Lengths are metres, x east, y south and z up, heading 0 east and growing clockwise.
export const HZ = 60, FPS = 24, FRAMES = 362;
const DT = 1 / HZ, G = 9.81;

export const WING = { bank: 0.95, roll: 1.9, pitch: 0.5, nose: 0.9, drag: 0.0011, stall: 9, span: 7.2 };
export const RINGS = [[72, 6, 56], [142, 40, 49], [192, 104, 43], [196, 236, 55]].map(([x, y, z]) => ({ x, y, z, r: 7 }));
// Warm air rises in a column under the big cloud.
export const THERMAL = { x: 208, y: 170, r: 30, lift: 6.5 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// The ground under the flight: slow rolling hills.
export const ground = (x, y) => 5 + 6 * Math.sin(x * 0.021 + 0.6) * Math.cos(y * 0.017) + 4 * Math.sin(x * 0.009 - y * 0.013 + 2);

export function start() {
  return { tick: 0, wing: { x: 0, y: 0, z: 62, h: 0.05, climb: -0.06, bank: 0, v: 19 }, passed: 0 };
}

export function step(s, act) {
  const { wing } = s, was = { x: wing.x, y: wing.y, z: wing.z };
  // Rule 1. The wing rolls and noses over only so fast.
  wing.bank += clamp(clamp(act.bank, -1, 1) * WING.bank - wing.bank, -WING.roll * DT, WING.roll * DT);
  let nose = clamp(act.pitch, -1, 1) * WING.pitch;
  // Rule 2. Too slow, and the nose drops whatever the pilot asks.
  if (wing.v < WING.stall) nose = Math.min(nose, -0.3);
  wing.climb += clamp(nose - wing.climb, -WING.nose * DT, WING.nose * DT);
  // Rule 3. Height is traded for speed, and the air takes its share, more in a turn.
  wing.v += (-G * Math.sin(wing.climb) - WING.drag * wing.v * wing.v * (1 + 1.2 * Math.tan(wing.bank) ** 2)) * DT;
  // Rule 4. A banked wing turns, faster when it flies slower.
  wing.h = wrap(wing.h + G * Math.tan(wing.bank) / wing.v * DT);
  // Rule 5. Warm air carries the wing up.
  const off = Math.hypot(wing.x - THERMAL.x, wing.y - THERMAL.y) / THERMAL.r;
  const lift = off < 1 ? THERMAL.lift * (1 - off * off) : 0;
  wing.x += Math.cos(wing.climb) * Math.cos(wing.h) * wing.v * DT;
  wing.y += Math.cos(wing.climb) * Math.sin(wing.h) * wing.v * DT;
  wing.z = Math.max(ground(wing.x, wing.y) + 2, wing.z + (Math.sin(wing.climb) * wing.v + lift) * DT);
  // Rule 6. A ring is taken by flying through it, in order.
  const ring = RINGS[s.passed];
  if (ring) {
    const [nx, ny] = normal(s.passed), side = p => (p.x - ring.x) * nx + (p.y - ring.y) * ny;
    if (side(was) < 0 && side(wing) >= 0 && Math.hypot(wing.x - ring.x, wing.y - ring.y, wing.z - ring.z) < ring.r) s.passed++;
  }
  s.tick++;
  return s;
}

// Each ring faces along the line from the one before to the one after.
export function normal(i) {
  const a = i ? RINGS[i - 1] : { x: 0, y: 0 }, b = RINGS[i + 1] || { x: 2 * RINGS[i].x - a.x, y: 2 * RINGS[i].y - a.y };
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  return [(b.x - a.x) / len, (b.y - a.y) / len];
}

// The scripted pilot: bank toward the next ring and hold the slope that meets it.
export function pilot(s) {
  const { wing } = s, ring = RINGS[s.passed];
  if (!ring) return { bank: clamp(-wing.bank * 2, -1, 1), pitch: -0.1 };
  const [nx, ny] = normal(s.passed), far = Math.hypot(ring.x - wing.x, ring.y - wing.y);
  // Aim a little before the ring while far away, so the wing arrives lined up with it.
  const lead = Math.min(far * 0.45, 22), tx = ring.x - nx * lead, ty = ring.y - ny * lead;
  const bank = clamp(wrap(Math.atan2(ty - wing.y, tx - wing.x) - wing.h) * 1.7, -1, 1);
  let pitch = Math.atan2(ring.z - wing.z, Math.max(far, 8)) / WING.pitch * 1.6;
  if (wing.v < 12.5) pitch = Math.min(pitch, -0.2);
  return { bank, pitch: clamp(pitch, -1, 1) };
}

export const COLUMNS = ["tick", "x", "y", "z", "heading", "climb", "bank", "speed", "rings", "pitch", "roll"];

const r = v => Math.round(v * 1000) / 1000;
export const policy = pilot;
export const row = (s, act) => [s.tick, r(s.wing.x), r(s.wing.y), r(s.wing.z), r(s.wing.h), r(s.wing.climb), r(s.wing.bank), r(s.wing.v), s.passed, r(act.pitch), r(act.bank)];

// The whole scripted flight, logged at the video frame rate.
export function episode() {
  const s = start(), rows = [];
  while (rows.length < FRAMES) {
    const act = policy(s);
    step(s, act);
    if (Math.floor(s.tick * FPS / HZ) !== Math.floor((s.tick - 1) * FPS / HZ)) rows.push(row(s, act));
  }
  return rows;
}

// What happens between two frames of a flight, in words, for the video model's prompt. The rings are left out:
// the code draws them, and a prompt that names one gets more of them painted.
export function describe(rows, from, to) {
  const part = rows.slice(from, to), bank = part.reduce((sum, row) => sum + row[6], 0) / part.length, rise = part[part.length - 1][3] - part[0][3];
  const turn = Math.abs(bank) > 0.25 ? `banks steeply to the ${bank > 0 ? "right" : "left"}` : Math.abs(bank) > 0.08 ? `leans gently to the ${bank > 0 ? "right" : "left"}` : "flies straight and level";
  // The hoops are the code's, so the prompt counts them: what is not named here, the video model adds as it likes.
  const done = part[part.length - 1][8] - part[0][8], left = RINGS.length - part[part.length - 1][8];
  const through = done ? ` It flies straight through ${done > 1 ? `${["", "", "two", "three", "four"][done]} glowing orange hoops, one after the other` : "a glowing orange hoop"} hanging in the sky; ${done > 1 ? "each hoop" : "the hoop"} turns green as the glider passes through and is left behind.` : "";
  const ahead = left ? ` ${done ? "The next" : "One"} glowing orange hoop hangs in the sky ahead${done ? "" : " and the glider steers towards it"}.` : "";
  return `The glider ${turn}${rise > 4 ? ", climbing on rising air" : rise < -4 ? ", trading height for speed" : ""}.${through}${ahead} Nothing else is in the air: no other hoops, no other gliders.`;
}

export const META = {
  key: "glide",
  title: "Glide through the rings",
  lede: "Pitch and roll. Code trades height for speed and turns a banked wing; a video model paints the hills.",
  ids: { wing: "red", rings: "green" },
  // The keys a player would hold: nose up or down, roll to either side.
  keys: row => ({ W: row[9], S: -row[9], A: -row[10], D: row[10] }),
  readout: row => [["Height", `${row[3].toFixed(0)} m`], ["Speed", `${(row[7] * 3.6).toFixed(0)} km/h`], ["Rings", `${row[8]} of ${RINGS.length}`]],
};

// The course from above: rings, the rising air, the track flown so far and the wing.
export function board(g, size, row, rows, index) {
  const span = 380, cx = 110, cy = 150, k = size / span, px = x => (x - cx) * k + size / 2, py = y => (y - cy) * k + size / 2;
  g.fillStyle = "#dfeccc";
  g.fillRect(0, 0, size, size);
  g.fillStyle = "rgba(255,255,255,.75)";
  g.strokeStyle = "rgba(60,110,200,.55)";
  g.lineWidth = 1.5;
  g.setLineDash([6, 5]);
  g.beginPath();
  g.arc(px(THERMAL.x), py(THERMAL.y), THERMAL.r * k, 0, 6.2832);
  g.fill();
  g.stroke();
  g.setLineDash([]);
  g.strokeStyle = "rgba(63,108,230,.5)";
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i <= index; i += 3) i ? g.lineTo(px(rows[i][1]), py(rows[i][2])) : g.moveTo(px(rows[i][1]), py(rows[i][2]));
  g.stroke();
  g.lineCap = "round";
  g.lineWidth = Math.max(4, 5 * k);
  RINGS.forEach((ring, i) => {
    const [nx, ny] = normal(i);
    g.strokeStyle = i < row[8] ? "#1f9d55" : "#e2a400";
    g.beginPath();
    g.moveTo(px(ring.x - ny * ring.r * 1.6), py(ring.y + nx * ring.r * 1.6));
    g.lineTo(px(ring.x + ny * ring.r * 1.6), py(ring.y - nx * ring.r * 1.6));
    g.stroke();
  });
  g.save();
  g.translate(px(row[1]), py(row[2]));
  g.rotate(row[4]);
  g.fillStyle = "#3f6ce6";
  g.beginPath();
  g.moveTo(11, 0);
  g.lineTo(-7, -11);
  g.lineTo(-3, 0);
  g.lineTo(-7, 11);
  g.closePath();
  g.fill();
  g.restore();
}
