// The scripted play of the T-pushing world: choose each push by trying it in the world's own rules first, walk
// round the T to the chosen spot, push, look again. Writes the state log at 24 fps.
//
//     node tools/world_push_plan.mjs gallery/world/scenes/push.play.json
import { start, step, wrap, HZ, T, HERO, FIELD, FRAMES, VIEW } from '../gallery/world/scenes/push.rules.js';
import { writeFileSync } from 'node:fs';

const FPS = 24, r3 = v => Math.round(v * 1000) / 1000;
const TURN = Number(process.env.TURN_WEIGHT || 3), HASTE = Number(process.env.HASTE || 0.12);
const STAND = HERO.r + 0.15, CLEAR = HERO.r + 0.1, ROUND = HERO.r + 0.5;

const toWorld = (b, [lx, ly]) => { const c = Math.cos(b.a), s = Math.sin(b.a); return [b.x + c * lx - s * ly, b.y + s * lx + c * ly]; };
const turnTo = (b, [lx, ly]) => { const c = Math.cos(b.a), s = Math.sin(b.a); return [c * lx - s * ly, s * lx + c * ly]; };
function clearance(b, x, y) {
  const c = Math.cos(b.a), s = Math.sin(b.a), dx = x - b.x, dy = y - b.y, lx = c * dx + s * dy, ly = -s * dx + c * dy;
  return Math.min(...T.boxes.map(([cx, cy, hw, hd]) => Math.hypot(Math.max(Math.abs(lx - cx) - hw, 0), Math.max(Math.abs(ly - cy) - hd, 0))));
}
const cost = s => Math.hypot(s.block.x - s.goal.x, s.block.y - s.goal.y) + TURN * Math.abs(wrap(s.block.a - s.goal.a));

// Every face of the T, with its outward normal, and spots along it half a metre apart.
const faces = T.outline.map((a, i) => {
  const b = T.outline[(i + 1) % T.outline.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const t = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  let n = [t[1], -t[0]];
  const mid = [(a[0] + b[0]) / 2 + n[0] * 0.2, (a[1] + b[1]) / 2 + n[1] * 0.2];
  if (clearance({ x: 0, y: 0, a: 0 }, mid[0], mid[1]) === 0) n = [-n[0], -n[1]];
  return { a, t, n, len };
});
const spots = faces.flatMap(f => {
  const count = Math.max(1, Math.floor((f.len - 0.8) / 0.5) + 1), gap = count > 1 ? (f.len - 0.8) / (count - 1) : 0;
  return Array.from({ length: count }, (_, k) => {
    const u = count > 1 ? 0.4 + gap * k : f.len / 2;
    return { p: [f.a[0] + f.t[0] * u, f.a[1] + f.t[1] * u], n: f.n };
  });
});
// Corners to walk round, half a metre off both faces.
const corners = faces.map((f, i) => { const g = faces[(i + faces.length - 1) % faces.length]; return [f.a[0] + (f.n[0] + g.n[0]) * ROUND, f.a[1] + (f.n[1] + g.n[1]) * ROUND]; });

function free(b, p, q) {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(len / 0.1));
  for (let i = 0; i <= n; i++) {
    const x = p[0] + (q[0] - p[0]) * i / n, y = p[1] + (q[1] - p[1]) * i / n;
    if (clearance(b, x, y) < CLEAR || Math.hypot(x, y) > FIELD - 0.2) return false;
  }
  return true;
}
// Shortest way from p to q that keeps clear of the T.
function route(b, p, q) {
  const nodes = [p, ...corners.map(c => toWorld(b, c)), q], last = nodes.length - 1;
  const far = nodes.map(() => Infinity), from = nodes.map(() => -1), done = nodes.map(() => false);
  far[0] = 0;
  for (;;) {
    let i = -1;
    nodes.forEach((_, k) => { if (!done[k] && far[k] < Infinity && (i < 0 || far[k] < far[i])) i = k; });
    if (i < 0) return null;
    if (i === last) break;
    done[i] = true;
    nodes.forEach((node, k) => {
      if (done[k]) return;
      const d = far[i] + Math.hypot(node[0] - nodes[i][0], node[1] - nodes[i][1]);
      if (d < far[k] && free(b, nodes[i], node)) { far[k] = d; from[k] = i; }
    });
  }
  const path = [];
  for (let i = last; i > 0; i = from[i]) path.unshift(nodes[i]);
  return { path, length: far[last] };
}
// Step away from the T before walking anywhere, so that leaving does not drag it.
function clearOf(s) {
  const { hero, block } = s;
  if (clearance(block, hero.x, hero.y) >= CLEAR + 0.05) return [hero.x, hero.y];
  let best = null;
  for (let k = 0; k < 24; k++) {
    const a = k * Math.PI / 12, x = hero.x + Math.cos(a) * 0.6, y = hero.y + Math.sin(a) * 0.6, c = clearance(block, x, y);
    if (!best || c > best.c) best = { c, x, y };
  }
  return [best.x, best.y];
}

function tryPush(s0, spot, secs) {
  const s = structuredClone(s0), at = toWorld(s.block, [spot.p[0] + spot.n[0] * STAND, spot.p[1] + spot.n[1] * STAND]);
  const dir = turnTo(s.block, [-spot.n[0], -spot.n[1]]);
  Object.assign(s.hero, { x: at[0], y: at[1], vx: 0, vy: 0 });
  s.contact = null;
  for (let i = 0; i < secs * HZ; i++) step(s, { x: dir[0], y: dir[1], run: false });
  for (let i = 0; i < 0.5 * HZ; i++) step(s, { x: 0, y: 0, run: false });
  return { s, at, dir };
}

function choose(s) {
  const here = clearOf(s), now = cost(s);
  let best = null;
  for (const spot of spots) {
    const at = toWorld(s.block, [spot.p[0] + spot.n[0] * STAND, spot.p[1] + spot.n[1] * STAND]);
    if (clearance(s.block, at[0], at[1]) < CLEAR || Math.hypot(at[0], at[1]) > FIELD - 0.3) continue;
    const way = route(s.block, here, at);
    if (!way) continue;
    for (const secs of [0.4, 0.8, 1.2, 1.8, 2.5, 3.5, 5]) {
      const tried = tryPush(s, spot, secs), after = cost(tried.s);
      const score = after + HASTE * (way.length / 4 + secs);
      if (after < now - 0.03 && (!best || score < best.score)) best = { score, after, spot, secs, way, at: tried.at, dir: tried.dir, here };
    }
  }
  return best;
}

const s = start(), rows = [], plan = [];
// The view stands still, so ahead and aside mean the same thing for the whole play.
const yaw = VIEW.yaw;
function tick(cmd) {
  // The same command as the page would log it: ahead and to the side of the view.
  const fx = Math.sin(yaw), fy = Math.cos(yaw), acted = [r3(cmd.x * fx + cmd.y * fy), r3(-cmd.x * fy + cmd.y * fx), +cmd.run];
  step(s, cmd);
  if (Math.floor(s.tick * FPS / HZ) !== Math.floor((s.tick - 1) * FPS / HZ))
    rows.push([s.tick, r3(s.hero.x), r3(s.hero.y), r3(s.hero.face), s.hero.gait, r3(s.block.x), r3(s.block.y), r3(s.block.a), r3(yaw), ...acted]);
}
const rest = secs => { for (let i = 0; i < secs * HZ; i++) tick({ x: 0, y: 0, run: false }); };
function walk(to, last) {
  for (let i = 0; i < 20 * HZ; i++) {
    const dx = to[0] - s.hero.x, dy = to[1] - s.hero.y, d = Math.hypot(dx, dy);
    if (d < (last ? 0.06 : 0.25)) return;
    const slow = last && d < 0.5 ? Math.max(0.25, d / 0.5) : 1;
    tick({ x: dx / d * slow, y: dy / d * slow, run: d > 3.5 });
  }
}

rest(0.6);
for (let n = 0; n < 40 && !s.reached; n++) {
  const next = choose(s);
  if (!next) { plan.push('no push helps'); break; }
  walk(next.here, false);
  next.way.path.forEach((p, i) => {
    walk(p, i === next.way.path.length - 1);
  });
  rest(0.15);
  const before = { t: s.tick / HZ, off: s.off, skew: s.skew };
  for (let i = 0; i < next.secs * HZ && !s.reached; i++) tick({ x: next.dir[0], y: next.dir[1], run: false });
  rest(0.45);
  plan.push(`push ${n + 1}: walk ${next.way.length.toFixed(1)} m, push ${next.secs}s from t=${before.t.toFixed(1)}s | off ${before.off.toFixed(2)} -> ${s.off.toFixed(2)}, skew ${before.skew.toFixed(2)} -> ${s.skew.toFixed(2)} (expected cost ${next.after.toFixed(2)}, got ${cost(s).toFixed(2)})`);
}
rest(1.2);
// Stand a little longer if the play is shorter than the clip.
while (rows.length < FRAMES) rest(0.1);
console.log(plan.join('\n'));
console.log(`reached=${s.reached} off=${s.off.toFixed(2)} skew=${s.skew.toFixed(2)} seconds=${(s.tick / HZ).toFixed(1)} rows=${rows.length}`);
const gaits = rows.map(row => row[4][0]).join('');
console.log(gaits.match(/.{1,120}/g).join('\n'));
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ rows }) + '\n');
