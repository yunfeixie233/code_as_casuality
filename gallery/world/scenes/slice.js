// The throw as its rules hold it: balls, their halves, and the stroke of the blade.
import { THREE, tree, flat, ground } from "./kit.js";
import { VIEW, KINDS, THROWS } from "./slice.rules.js";

export const SETUP = { fog: [90, 420], sun: [2.0, 0.5] };
const EYE = 2.3;

// A ribbon through the last places of the blade, thin at the tail.
function streak(width) {
  const geometry = new THREE.BufferGeometry(), points = 8, at = new Float32Array(points * 6), index = [];
  for (let i = 0; i < points - 1; i++) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  geometry.setAttribute("position", new THREE.BufferAttribute(at, 3));
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  mesh.userData.lay = trail => {
    mesh.visible = trail.length > 1;
    if (!mesh.visible) return;
    for (let i = 0; i < points; i++) {
      const k = Math.min(i, trail.length - 1), [x, y] = trail[k], a = trail[Math.max(0, k - 1)], b = trail[Math.min(trail.length - 1, k + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len, half = width * k / (trail.length - 1);
      at.set([x + nx * half, y + ny * half, 0.8, x - nx * half, y - ny * half, 0.8], i * 6);
    }
    geometry.attributes.position.needsUpdate = true;
  };
  return mesh;
}

// The face of a cut: flesh inside a rind, with what tells the fruit apart at a glance (segments, seeds, leaves).
const FACE = {
  watermelon: { rind: ["#2f5f2c", "#dfe9c4"], seeds: 16 },
  orange: { rind: ["#e8891f", "#fbf0dc"], spokes: 10 },
  tomato: { rind: ["#c5281f"], cells: 4 },
  "red cabbage": { rind: ["#66306a"], rings: 6 },
  lemon: { rind: ["#e5c530", "#fdf8e4"], spokes: 9 },
};
function face(kind) {
  const size = 128, mid = size / 2, canvas = Object.assign(document.createElement("canvas"), { width: size, height: size }), g = canvas.getContext("2d");
  const look = FACE[kind.name], disc = (r, fill) => { g.beginPath(); g.arc(mid, mid, r, 0, 6.2832); g.fillStyle = fill; g.fill(); };
  const pale = look.rind[look.rind.length - 1];
  let r = mid;
  for (const fill of look.rind) { disc(r, fill); r -= mid * 0.09; }
  disc(r, look.rings ? "#f3ecf4" : kind.flesh);
  g.strokeStyle = pale;
  g.lineWidth = 3;
  for (let i = 0; i < (look.spokes || 0); i++) {
    const a = i * 6.2832 / look.spokes;
    g.beginPath(); g.moveTo(mid, mid); g.lineTo(mid + Math.cos(a) * r, mid + Math.sin(a) * r); g.stroke();
  }
  if (look.spokes) disc(mid * 0.1, pale);
  for (let i = 0; i < (look.seeds || 0); i++) {
    const a = i * 2.4, far = r * (0.35 + 0.5 * ((i * 7) % 5) / 5);
    g.beginPath(); g.ellipse(mid + Math.cos(a) * far, mid + Math.sin(a) * far, 4, 2.2, a, 0, 6.2832); g.fillStyle = "#2a1512"; g.fill();
  }
  for (let i = 0; i < (look.cells || 0); i++) {
    const a = i * 6.2832 / look.cells + 0.4;
    g.beginPath(); g.ellipse(mid + Math.cos(a) * r * 0.5, mid + Math.sin(a) * r * 0.5, r * 0.3, r * 0.2, a + 1.5708, 0, 6.2832); g.fillStyle = "#f0a27c"; g.fill();
    g.beginPath(); g.ellipse(mid + Math.cos(a) * r * 0.5, mid + Math.sin(a) * r * 0.5, r * 0.16, r * 0.08, a + 1.5708, 0, 6.2832); g.fillStyle = "#f3d98c"; g.fill();
  }
  if (look.cells) disc(r * 0.16, "#f4c9b0");
  g.strokeStyle = look.rind[0];
  for (let i = 1; i <= (look.rings || 0); i++) {
    g.lineWidth = 4;
    g.beginPath(); g.ellipse(mid, mid + r * 0.08 * i, r * i / (look.rings + 0.6), r * i / (look.rings + 0.6) * 0.9, 0, 0, 6.2832); g.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, metalness: 0 });
}
// A half leans its cut face towards the camera while it spins, so a cut never looks like a whole.
const LEAN = -0.9;

// Rows of trees stand well behind the plane the balls fly in.
function orchard() {
  const group = new THREE.Group();
  for (let row = 0; row < 5; row++) for (let i = -7; i <= 7; i++) {
    group.add(tree(i * 8.5 + (row % 2) * 4.2, -24 - row * 12, 2.1 + 0.4 * Math.sin(i * 2.3 + row), row * 31 + i + 60));
  }
  return group;
}

export function build(studio) {
  // One whole ball and two halves for every throw, shown as the state says.
  const pool = THROWS.map(b => {
    const paint = flat(KINDS[b.colour].skin), inside = face(KINDS[b.colour]), whole = new THREE.Mesh(new THREE.SphereGeometry(b.r, 28, 18), paint);
    const halves = [1, -1].map(() => {
      const half = new THREE.Group();
      half.add(new THREE.Mesh(new THREE.SphereGeometry(b.r, 28, 10, 0, 6.2832, 0, Math.PI / 2), paint), new THREE.Mesh(new THREE.CircleGeometry(b.r, 28).rotateX(Math.PI / 2), inside));
      half.rotation.order = "ZXY";
      half.rotation.x = LEAN;
      return half;
    });
    studio.scene.add(studio.mark(whole, "red"), ...halves.map(half => studio.mark(half, "green")));
    return { whole, halves };
  });
  const blade = streak(0.16);
  studio.skip(blade);
  studio.scene.add(ground(), orchard(), blade);

  return {
    reset() {},
    // row is [tick, blade x, blade y, blade down, cuts, balls, trail]; a ball is [id, half, x, y, angle, ...].
    pose(row) {
      for (const { whole, halves } of pool) whole.visible = halves[0].visible = halves[1].visible = false;
      for (const [id, half, x, y, a] of row[5]) {
        const item = half ? pool[id].halves[half > 0 ? 0 : 1] : pool[id].whole;
        item.visible = true;
        item.position.set(x, y, 0);
        item.rotation.z = a + (half < 0 ? Math.PI : 0);
      }
      blade.userData.lay(row[6]);
      // The camera never moves. Its window is shifted up so that the plane of the balls fills the picture exactly.
      const camera = studio.camera, near = 0.3, k = near / VIEW.back;
      camera.position.set(VIEW.x, EYE, VIEW.back);
      camera.rotation.set(0, 0, 0);
      camera.projectionMatrix.makePerspective(-VIEW.wide / 2 * k, VIEW.wide / 2 * k, (VIEW.y + VIEW.high / 2 - EYE) * k, (VIEW.y - VIEW.high / 2 - EYE) * k, near, 3000);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    },
  };
}
