// A duel on a stone plaza, seen from the side. The rules of two fighters, of a blow and of stopped time, the
// scripted player and the rival. State in, state out: no rendering and no model call.
// Lengths are metres, x east and y south as on the map. The view looks north, so east is to the right.
export const HZ = 60, FPS = 24, FRAMES = 362;
const DT = 1 / HZ;

export const ARENA = 13;
export const BODY = { r: 0.5, walk: 4, accel: 30, reach: 1.95, arc: 0.95, wind: 0.14, land: 0.1, rest: 0.24, lunge: 3.2, shove: 7.5, hurt: 0.55, grip: 11, hp: 4 };
// Stopped time lasts as long as one window of the video model paints.
// Time stops for as long as the video model paints in one stretch, and on the frame where a stretch begins.
export const STOP = { long: 3.75, from: 197 / 24 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const fighter = (x, y, face) => ({ x, y, vx: 0, vy: 0, face, hp: BODY.hp, act: "ready", t: 0, hit: false, wait: 0 });

export function start() {
  return { tick: 0, a: fighter(-3.5, 0.6, 0), b: fighter(7.5, -0.6, Math.PI), frozen: 0, used: false, kept: [] };
}

// A blow lands on a body: it loses a point, is thrown along the blow, and falls when nothing is left.
function land(body, x, y, blows = 1) {
  body.hp = Math.max(0, body.hp - blows);
  body.vx += x * BODY.shove * (1 + 0.45 * (blows - 1));
  body.vy += y * BODY.shove * (1 + 0.45 * (blows - 1));
  body.act = body.hp ? "hurt" : "down";
  body.t = BODY.hurt * (1 + 0.5 * (blows - 1));
}

// One fighter for one tick. want is { x, y, hit }: where to walk, at most unit length, and whether to strike.
function act(s, me, other, want, still) {
  if (me.act === "down") {
    me.t = Math.max(0, me.t - DT);
    want = { x: 0, y: 0, hit: false };
  } else if (me.act === "hurt") {
    me.t -= DT;
    if (me.t <= 0) me.act = "ready";
    want = { x: 0, y: 0, hit: false };
  } else if (me.act === "strike") {
    me.t += DT;
    const ux = Math.cos(me.face), uy = Math.sin(me.face), dx = other.x - me.x, dy = other.y - me.y, far = Math.hypot(dx, dy);
    // Rule 2. A blow lands once, while the fist is out, on a rival within reach and in front.
    if (!me.hit && me.t >= BODY.wind && me.t < BODY.wind + BODY.land && other.act !== "down" && far < BODY.reach && Math.abs(wrap(Math.atan2(dy, dx) - me.face)) < BODY.arc) {
      me.hit = true;
      // Rule 4. A blow on a body outside time is kept, and lands when time moves again.
      if (still) s.kept.push([ux, uy]);
      else land(other, ux, uy);
    }
    if (me.t >= BODY.wind + BODY.land + BODY.rest) { me.act = "ready"; me.wait = 0.12; }
    want = { x: me.t < BODY.wind ? ux * BODY.lunge / BODY.walk : 0, y: me.t < BODY.wind ? uy * BODY.lunge / BODY.walk : 0, hit: false };
  } else {
    me.wait = Math.max(0, me.wait - DT);
    if (other.act !== "down") me.face += wrap(Math.atan2(other.y - me.y, other.x - me.x) - me.face) * Math.min(1, 14 * DT);
    if (want.hit && me.wait <= 0) { me.act = "strike"; me.t = 0; me.hit = false; }
  }
  // Rule 1. A fighter walks where it is told. A body that was hit slides until the stone stops it.
  const free = me.act === "hurt" || me.act === "down", ax = free ? -me.vx : want.x * BODY.walk - me.vx, ay = free ? -me.vy : want.y * BODY.walk - me.vy;
  const gain = Math.min(1, (free ? BODY.grip : BODY.accel) * DT / (Math.hypot(ax, ay) || 1));
  me.vx += ax * gain;
  me.vy += ay * gain;
  me.x += me.vx * DT;
  me.y += me.vy * DT;
}

// One tick. cmd is { x, y, hit, stop } for the fighter in red; the rival plays by its own rule.
export function step(s, cmd) {
  const { a, b } = s;
  // Rule 3. Stopping time holds the rival and everything it would do. It can be done once.
  if (cmd.stop && !s.used && a.act !== "down") { s.frozen = STOP.long; s.used = true; }
  const still = s.frozen > 0;
  act(s, a, b, cmd, still);
  if (!still) act(s, b, a, rival(s), false);
  if (still) {
    s.frozen = Math.max(0, s.frozen - DT);
    if (!s.frozen && s.kept.length) {
      const x = s.kept.reduce((sum, blow) => sum + blow[0], 0), y = s.kept.reduce((sum, blow) => sum + blow[1], 0), size = Math.hypot(x, y) || 1;
      land(b, x / size, y / size, s.kept.length);
      s.kept = [];
    }
  }
  // Rule 5. Two bodies do not share a place, and nobody leaves the plaza.
  const dx = b.x - a.x, dy = b.y - a.y, far = Math.hypot(dx, dy) || 1e-6, over = 2 * BODY.r - far;
  if (over > 0 && a.act !== "down" && b.act !== "down") {
    const share = still ? 1 : 0.5;
    a.x -= dx / far * over * share;
    a.y -= dy / far * over * share;
    if (!still) { b.x += dx / far * over * 0.5; b.y += dy / far * over * 0.5; }
  }
  for (const body of [a, b]) {
    const out = Math.hypot(body.x, body.y);
    if (out <= ARENA) continue;
    body.x *= ARENA / out;
    body.y *= ARENA / out;
    const ux = body.x / ARENA, uy = body.y / ARENA, away = Math.max(0, body.vx * ux + body.vy * uy);
    body.vx -= ux * away;
    body.vy -= uy * away;
  }
  s.tick++;
  return s;
}

// The rival closes in, strikes when in reach, and backs off for a moment after a blow either way.
// The rules as the page shows them.
export const RULES = [act, step];

export function rival(s) {
  const { a, b } = s, dx = a.x - b.x, dy = a.y - b.y, far = Math.hypot(dx, dy) || 1, t = s.tick / HZ;
  if (a.act === "down") return { x: 0, y: 0, hit: false };
  if (b.wait > 0 || a.act === "hurt") return { x: -dx / far * 0.7, y: -dy / far * 0.7, hit: false };
  const side = Math.sin(t * 1.3) * 0.45;
  if (far > BODY.reach - 0.35) return { x: dx / far * 0.62 - dy / far * side, y: dy / far * 0.62 + dx / far * side, hit: false };
  return { x: 0, y: 0, hit: Math.sin(t * 2.1) > -0.2 };
}

// The scripted player: land a blow, take one, stop time as the rival closes in, walk round the frozen rival and
// strike it from behind, then finish the fight. What it remembers of its own plan is kept in s.plan.
export function player(s) {
  const { a, b } = s, t = s.tick / HZ, dx = b.x - a.x, dy = b.y - a.y, far = Math.hypot(dx, dy) || 1;
  const plan = s.plan || (s.plan = { step: "open", since: 0 }), idle = { x: 0, y: 0, hit: false, stop: false };
  const next = step => { plan.step = step; plan.since = t; };
  const to = (x, y, pace = 1) => {
    const ex = x - a.x, ey = y - a.y, d = Math.hypot(ex, ey);
    return d < 0.12 ? { x: 0, y: 0 } : { x: ex / d * Math.min(pace, d / 0.4), y: ey / d * Math.min(pace, d / 0.4) };
  };
  const close = () => far > BODY.reach - 0.3 ? { ...idle, x: dx / far * 0.9, y: dy / far * 0.9 } : { ...idle, hit: true };
  if (a.act === "hurt" || a.act === "down") return idle;
  switch (plan.step) {
    case "open":
      if (t > 0.9) next("first");
      return idle;
    case "first":
      if (b.hp < BODY.hp) next("back");
      return close();
    case "back":
      // Out of reach and a step towards the view, then stand and take what comes.
      if (t - plan.since > 0.9) next("take");
      return { ...idle, x: -dx / far * 0.75, y: 0.4 };
    case "take":
      if (a.hp < BODY.hp) next("away");
      return idle;
    case "away":
      // Keep out of reach until it is time, then let the rival come.
      if (t >= STOP.from - 1) next("wait");
      return far < 3.6 ? { ...idle, x: -Math.sign(dx) * 0.8, y: -dy / far * 0.3 } : idle;
    case "wait":
      // Time is stopped on the moment, as the rival closes in.
      if (t >= STOP.from) { next("held"); return { ...idle, stop: true }; }
      return idle;
    case "held": {
      const spent = t - plan.since;
      if (!s.frozen) { next("finish"); return idle; }
      if (spent < 0.5) return idle;
      // Round the far side of the frozen rival, then strike it from behind until time is about to move.
      if (!plan.side) plan.side = Math.sign(dx) || 1;
      const spot = [b.x + plan.side * 1.5, b.y];
      if (!plan.there && Math.hypot(spot[0] - a.x, spot[1] - a.y) < 0.2) plan.there = true;
      if (!plan.there) return { ...idle, ...((a.x - b.x) * plan.side > -0.4 ? to(spot[0], spot[1]) : to(b.x - plan.side * 0.2, b.y - 2.2)) };
      return { ...idle, hit: s.frozen > 0.45 && s.kept.length < 3 };
    }
    case "finish":
      if (b.act === "down") { next("over"); return idle; }
      return close();
    default:
      // Stand a moment, then step back from the fallen rival.
      return t - plan.since < 1.2 || t - plan.since > 2.6 ? idle : { ...idle, x: -Math.sign(dx || 1) * 0.4, y: 0.25 };
  }
}

export const COLUMNS = ["tick", "red_x", "red_y", "red_face", "red_act", "red_hp", "red_phase", "teal_x", "teal_y", "teal_face", "teal_act", "teal_hp", "teal_phase",
  "time_stopped", "kept_blows", "ahead", "side", "strike", "stop"];

const r = v => Math.round(v * 1000) / 1000;
export const policy = player;
export const row = (s, cmd) => [s.tick, r(s.a.x), r(s.a.y), r(s.a.face), s.a.act, s.a.hp, r(s.a.t), r(s.b.x), r(s.b.y), r(s.b.face), s.b.act, s.b.hp, r(s.b.t),
  r(s.frozen), s.kept.length, r(-cmd.y), r(cmd.x), +(s.a.act === "strike" && s.a.t < BODY.wind + BODY.land), +(s.frozen > STOP.long - 0.5)];

// The whole scripted duel, logged at the video frame rate.
export function episode() {
  const s = start(), rows = [];
  while (rows.length < FRAMES) {
    const cmd = policy(s);
    step(s, cmd);
    if (Math.floor(s.tick * FPS / HZ) !== Math.floor((s.tick - 1) * FPS / HZ)) rows.push(row(s, cmd));
  }
  return rows;
}

// What happens between two frames of a play, in words, for the video model's prompt.
export function describe(rows, from, to) {
  const part = rows.slice(from, to), first = part[0], last = part[part.length - 1];
  // Time was stopped, or blows were still kept, on the frame before: this stretch opens with their release.
  const before = rows[Math.max(0, from - 1)];
  const still = part.filter(row => row[13] > 0).length / part.length, freed = (first[13] > 0 || before[13] > 0 || before[14] > 0) && last[13] === 0;
  const red = first[11] - last[11], teal = first[5] - last[5];
  if (first[10] === "down" && !freed) return "The {b} lies knocked out on the stone. The {a} stands over the fallen rival, breathing hard, clothes moving in the wind.";
  if (still > 0.5) return "Time stands still. The {b} is frozen in the middle of a step like a statue, and nothing else in the world moves: the colours have drained to deep violet and grey, and dust hangs motionless in the air. Only the {a} moves, walking calmly round the frozen rival and driving heavy punches into the motionless body.";
  if (freed && first[10] === "down") return "Time moves again and the warm colours return. The {b} is hurled backwards through the air across the plaza by the punches from before, crashes onto the stone and lies still on the ground, knocked out, until the end. The {a} stays in one place, lowers both fists and stands watching, coat moving in the wind.";
  if (freed) return `Time moves again and every blow lands at once: the {b} is hurled backwards across the plaza and staggers back up. ${last[10] === "down" ? "The {a} strides in and knocks the rival down with one last punch." : "The {a} strides after."}`;
  const end = last[10] === "down" ? " The {b} falls and stays down." : "";
  if (red && teal) return `The two fighters trade heavy punches at close range, and each staggers back from the other's blow.${end}`;
  if (red) return `The {a} lunges and lands a straight punch, and the {b} staggers back.${end}`;
  if (teal) return "The {b} darts in and lands a punch, and the {a} staggers back.";
  return "The two fighters close in on each other with raised fists, circling warily.";
}

export const META = {
  key: "duel",
  title: "Duel with stopped time",
  lede: "Walk, strike, stop time. Code holds the fighters, every blow and the frozen clock; a video model draws the manga.",
  ids: { a: "red", b: "green" },
  // The keys a player would hold: step away from the view or towards it, left or right, and the two moves.
  keys: row => ({ W: row[15], S: -row[15], A: -row[16], D: row[16], more: [["Strike", row[17]], ["Stop time", row[18]]] }),
  readout: row => [["Red", `${row[5]} of ${BODY.hp}, ${row[4]}`], ["Teal", `${row[11]} of ${BODY.hp}, ${row[13] > 0 ? "frozen" : row[10]}`],
    ["Time", row[13] > 0 ? `stopped, ${row[13].toFixed(1)} s left` : "running"], ["Blows kept", `${row[14]}`]],
};

// The plaza from above: both fighters, what they have left, and whether time is running.
export function board(g, size, row) {
  const k = size / (2 * ARENA + 4), still = row[13] > 0, px = x => size / 2 + x * k, py = y => size / 2 + y * k;
  g.fillStyle = still ? "#3a3360" : "#f1eee7";
  g.fillRect(0, 0, size, size);
  g.beginPath();
  g.arc(size / 2, size / 2, ARENA * k, 0, 6.2832);
  g.fillStyle = still ? "#57507f" : "#dcd7cb";
  g.fill();
  for (const [x, y, face, state, hp, colour] of [[row[7], row[8], row[9], row[10], row[11], "#12a594"], [row[1], row[2], row[3], row[4], row[5], "#d63a2f"]]) {
    g.save();
    g.translate(px(x), py(y));
    for (let i = 0; i < BODY.hp; i++) {
      g.fillStyle = i < hp ? colour : still ? "rgba(255,255,255,.2)" : "rgba(0,0,0,.12)";
      g.fillRect((i - BODY.hp / 2) * 7, -22, 5, 5);
    }
    g.rotate(face);
    g.fillStyle = colour;
    g.globalAlpha = state === "down" ? 0.45 : 1;
    g.beginPath();
    g.arc(0, 0, Math.max(BODY.r * k, 6), 0, 6.2832);
    g.fill();
    g.fillRect(0, -2, state === "strike" ? BODY.reach * k : Math.max(BODY.r * k, 6) + 5, 4);
    g.restore();
  }
}
