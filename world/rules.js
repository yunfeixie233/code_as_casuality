// The rules of the meadow, written once. State in, state out: no rendering and no model call.
// Lengths are metres, angles radians, x east and y south, as on the map.
export const HZ = 60;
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

export function start() {
  return {
    tick: 0,
    hero: { x: -7.5, y: 9.5, vx: 0, vy: 0, face: -0.9, gait: "rest" },
    block: { x: -2, y: 2.5, a: 0.42, vx: 0, vy: 0, w: 0 },
    goal: { x: 6.5, y: -6.5, a: -0.95 },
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
