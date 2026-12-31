// The throw as its rules hold it: balls, their halves, and the stroke of the blade.
import { THREE, flat, ground } from "./kit.js";
import { VIEW, COLOURS, THROWS } from "./slice.rules.js";

export const SETUP = { fog: [80, 420] };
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

export function build(studio) {
  // One whole ball and two halves for every throw, shown as the state says.
  const inside = flat("#fff1d0"), pool = THROWS.map(b => {
    const paint = flat(COLOURS[b.colour]), whole = new THREE.Mesh(new THREE.SphereGeometry(b.r, 28, 18), paint);
    const halves = [1, -1].map(() => {
      const half = new THREE.Group();
      half.add(new THREE.Mesh(new THREE.SphereGeometry(b.r, 28, 10, 0, 6.2832, 0, Math.PI / 2), paint), new THREE.Mesh(new THREE.CircleGeometry(b.r, 28).rotateX(Math.PI / 2), inside));
      return half;
    });
    for (const item of [whole, ...halves]) studio.scene.add(studio.mark(item, "red"));
    return { whole, halves };
  });
  const blade = streak(0.16);
  studio.skip(blade);
  studio.scene.add(ground(), blade);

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
