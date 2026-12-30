// Physics is the authority for the pose. Frames and diffusion never feed back.
// +x right, +y down, clockwise radians. 100 image pixels = 1 solver unit.
const { World, Vec2, Polygon, Box, Circle } = globalThis.planck;
export const HZ = 120,
  FPS = 24,
  SUBSTEPS = HZ / FPS,
  SPEED = 192;
export const KEYS = 'wasdijkl';
const S = 100,
  dt = 1 / HZ,
  EPS = 1e-6;
const BLOCK = 1,
  HAND = 2,
  WALL = 4,
  BRIDGE = 8,
  LIMIT = 16,
  GUIDE = 32;
const point = (x, y) => Vec2(x / S, y / S);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const rect = (l, t, r, b) => Box((r - l) / 2 / S, (b - t) / 2 / S, point((r + l) / 2, (t + b) / 2));
const fixture = (body, shape, cat, mask, density = 0, friction = 0.36) =>
  body.createFixture(shape, {
    density,
    friction,
    restitution: 0,
    filterCategoryBits: cat,
    filterMaskBits: mask,
  });
const setPose = (body, p) => body.setTransform(point(p.x, p.y), p.a || 0);
const pose = (body) => ({
  x: body.getPosition().x * S,
  y: body.getPosition().y * S,
  a: body.getAngle(),
});
export function command(keys, slow = false) {
  let code = slow ? 256 : 0;
  for (const key of keys) if (KEYS.includes(key)) code |= 1 << KEYS.indexOf(key);
  return code;
}
export function direction(bits, i) {
  bits >>= i * 4;
  return [Number(!!(bits & 8)) - Number(!!(bits & 2)), Number(!!(bits & 4)) - Number(!!(bits & 1))];
}
export function shape(scene) {
  const { width: w, cap: h, stem: s, height: H } = scene.block;
  return [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [s / 2, h / 2],
    [s / 2, H - h / 2],
    [-s / 2, H - h / 2],
    [-s / 2, h / 2],
    [-w / 2, h / 2],
  ];
}
export function jaw(arm) {
  // Two closed copper fingers form one tapered pusher. Behind them the
  // rectangular mounting plate contacts the T. The wrist rides above it.
  const { sign: d, jaw: w, half: h } = arm;
  return [
    [0, -3],
    [-d * (w - 30), -h],
    [-d * w, -h],
    [-d * w, h],
    [-d * (w - 30), h],
    [0, 3],
  ];
}
export class PushWorld {
  constructor(scene, initial = null) {
    this.scene = scene;
    this.time = 0;
    const world = (this.world = new World({
      gravity: Vec2(0, 0),
      allowSleep: true,
      continuousPhysics: true,
    }));
    const [l, t, r, b] = scene.bounds;
    const floor = world.createBody({ userData: 'wall' });
    for (const a of [
      [l - 50, t - 50, l, b + 50],
      [r, t - 50, r + 50, b + 50],
      [l, t - 50, r, t],
      [l, b, r, b + 50],
    ])
      fixture(floor, rect(...a), WALL, BLOCK, 0, 0.44);
    // Stops constrain the tip only, allowing the elevated robot shafts to
    // traverse the outer rails. +/- 52 px keeps the closed fingers on the bed.
    this.stops = [l + 5, t + 53, r - 5, b - 53];
    const [x0, y0, x1, y1] = this.stops;
    for (const a of [
      [x0 - 42, y0 - 42, x0 - 2, y1 + 42],
      [x1 + 2, y0 - 42, x1 + 42, y1 + 42],
      [x0 - 40, y0 - 42, x1 + 40, y0 - 2],
      [x0 - 40, y1 + 2, x1 + 40, y1 + 42],
    ])
      fixture(floor, rect(...a), LIMIT, GUIDE);
    const { width: w, cap: h, stem: s, height: H } = scene.block;
    this.block = world.createDynamicBody({ userData: 'T', bullet: true });
    // No overlap between the two solid rectangles. Planck computes the true
    // centre of mass and inertia, including the stem's parallel-axis term.
    fixture(this.block, rect(-w / 2, -h / 2, w / 2, h / 2), BLOCK, HAND | WALL, 1, 0.44);
    fixture(this.block, rect(-s / 2, h / 2, s / 2, H - h / 2), BLOCK, HAND | WALL, 1, 0.44);
    setPose(this.block, initial?.block || scene.block);
    this.arms = scene.arms.map((a, i) => {
      const body = world.createDynamicBody({
        fixedRotation: true,
        bullet: true,
        userData: i ? 'right' : 'left',
      });
      const d = a.sign,
        end = -d * a.jaw;
      fixture(body, Polygon(jaw(a).map((p) => point(...p))), HAND, BLOCK | HAND | BRIDGE, 1.45, 0.58);
      fixture(
        body,
        rect(Math.min(-149 * d, end), -49, Math.max(-149 * d, end), 49),
        HAND,
        BLOCK | HAND | BRIDGE,
        1.45,
        0.42,
      );
      // Elevated wrists and telescoping rail links can collide with the
      // opposite robot, but cannot push the T through the tabletop.
      fixture(body, rect(-185 * d - 19, -84, -185 * d + 19, 84), BRIDGE, HAND | BRIDGE, 0, 0.08);
      fixture(body, rect(-580 * d - 388, -27, -580 * d + 388, 27), BRIDGE, HAND | BRIDGE, 0, 0.08);
      fixture(body, Circle(0.018), GUIDE, LIMIT, 0, 0);
      setPose(body, initial?.arms?.[i] || a);
      return body;
    });
    this.hits = [];
  }
  tick(bits = 0) {
    const [l, t, r, b] = this.stops;
    const speed = bits & 256 ? SPEED / 4 : SPEED;
    for (let i = 0; i < 2; i++) {
      const body = this.arms[i],
        p = body.getPosition();
      const [dx, dy] = direction(bits, i);
      const scale = speed / Math.max(1, Math.hypot(dx, dy));
      // Velocity control, not teleportation. A blocked tool stalls instead
      // of storing a target which would snap through the block on release.
      const vx = clamp(dx * scale, Math.min(0, (l - p.x * S) * HZ), Math.max(0, (r - p.x * S) * HZ));
      const vy = clamp(dy * scale, Math.min(0, (t - p.y * S) * HZ), Math.max(0, (b - p.y * S) * HZ));
      body.setLinearVelocity(point(vx, vy));
    }
    // Isotropic dry tabletop drag plus a small velocity-dependent term.
    // Approach zero monotonically, including at low frame rates on clients.
    const v = this.block.getLinearVelocity(),
      omega = this.block.getAngularVelocity();
    const drag = Math.max(0, 1 - dt * (5 + 4.3 / Math.max(EPS, v.length())));
    this.block.setLinearVelocity(Vec2(v.x * drag, v.y * drag));
    this.block.setAngularVelocity(
      Math.sign(omega) * Math.max(0, Math.abs(omega) * (1 - 6 * dt) - 4 * dt),
    );
    this.world.step(dt, 18, 10);
    this.time++;
    this.hits = [];
    for (let c = this.world.getContactList(); c; c = c.getNext()) {
      if (!c.isTouching() || !c.isEnabled()) continue;
      const a = c.getFixtureA().getBody().getUserData(),
        b = c.getFixtureB().getBody().getUserData();
      const n = c.getManifold().pointCount;
      const m = c.getWorldManifold(null);
      for (let j = 0; j < n; j++)
        this.hits.push({
          a,
          b,
          x: m.points[j].x * S,
          y: m.points[j].y * S,
          nx: m.normal.x,
          ny: m.normal.y,
          depth: -m.separations[j] * S,
        });
    }
  }
  get moving() {
    return (
      this.block.getLinearVelocity().lengthSquared() > 1e-8 ||
      Math.abs(this.block.getAngularVelocity()) > 0.0001
    );
  }
  snapshot() {
    return { tick: this.time, block: pose(this.block), arms: this.arms.map(pose), hits: this.hits };
  }
}
