// The flight as its rules hold it: the ground, the rings, the cloud over the rising air, and a wing.
import { THREE, flat, GRASS } from "./kit.js";
import { RINGS, THERMAL, WING, ground, normal } from "./glide.rules.js";

export const SETUP = { fog: [200, 1250] };
const MID = [110, 150], SPAN = 2600;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

function land() {
  const geometry = new THREE.PlaneGeometry(SPAN, SPAN, 200, 200).rotateX(-Math.PI / 2).translate(MID[0], 0, MID[1]), at = geometry.attributes.position;
  for (let i = 0; i < at.count; i++) at.setY(i, ground(at.getX(i), at.getZ(i)));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, flat(GRASS));
}

function rings() {
  const hoop = new THREE.TorusGeometry(7, 0.45, 10, 48);
  return RINGS.map((ring, i) => {
    const [nx, ny] = normal(i), mesh = new THREE.Mesh(hoop, new THREE.MeshBasicMaterial({ color: "#f7b733" }));
    mesh.position.set(ring.x, ring.z, ring.y);
    mesh.rotation.y = Math.atan2(nx, ny);
    return mesh;
  });
}

// A flat triangle with a capsule lying under it. It points along +z.
function glider() {
  const group = new THREE.Group(), half = WING.span / 2;
  const sail = new THREE.ShapeGeometry(new THREE.Shape([[0, 1.5], [half, -1.2], [0, -0.8], [-half, -1.2]].map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(Math.PI / 2);
  const pilot = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1, 6, 14).rotateX(Math.PI / 2), flat("#3f6ce6"));
  pilot.position.y = -0.9;
  group.add(new THREE.Mesh(sail, flat("#ffffff", { side: THREE.DoubleSide })), pilot);
  return group;
}

export function build(studio) {
  const hoops = rings(), wing = studio.mark(glider(), "red");
  const cloud = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false }));
  cloud.position.set(THERMAL.x, 150, THERMAL.y);
  cloud.scale.set(THERMAL.r * 1.5, 16, THERMAL.r * 1.5);
  for (const hoop of hoops) studio.mark(hoop, "green");
  studio.scene.add(land(), cloud, ...hoops, wing);
  let yaw = null;

  return {
    reset() { yaw = null; },
    // row is [tick, x, y, z, heading, climb, bank, speed, rings passed, pitch, roll].
    pose(row, rows, i, dt) {
      const [, x, y, z, h, climb, bank, , passed] = row;
      wing.position.set(x, z, y);
      wing.rotation.set(-climb, Math.atan2(Math.cos(h), Math.sin(h)), bank, "YXZ");
      hoops.forEach((hoop, k) => hoop.material.color.set(k < passed ? "#3ddc84" : "#f7b733"));
      // The camera trails the wing, swings round a little late, and leans part of the way into a turn.
      yaw = yaw === null ? h : yaw + wrap(h - yaw) * (1 - Math.exp(-2.6 * dt));
      const fx = Math.cos(yaw), fz = Math.sin(yaw);
      studio.camera.position.set(x - fx * 12, z + 3.4, y - fz * 12);
      studio.camera.lookAt(x + fx * 10, z - 0.6, y + fz * 10);
      studio.camera.rotateZ(-0.4 * bank);
    },
  };
}
