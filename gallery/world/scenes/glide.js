// The flight as its rules hold it: the ground, the rings, the cloud over the rising air, and a wing.
import { THREE, flat, foliage, seeded, GRASS } from "./kit.js";
import { RINGS, THERMAL, WING, ground, normal } from "./glide.rules.js";

export const SETUP = { fog: [220, 1500], sun: [2.2, 0.5], reach: 260 };
const MID = [110, 150], SPAN = 2600;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Farmland seen from the air: plots of a few crops in strips that do not line up, each its own tone. They are what
// tells how fast the ground goes by; one even green looks the same at any speed.
const CROPS = ["#6d7f3c", "#7d8b46", "#94905a", "#5d7838", "#a79d66", "#56703a", "#86924a"].map(colour => new THREE.Color(colour));
function crop(x, z) {
  const u = x * 0.87 + z * 0.5, v = z * 0.87 - x * 0.5, strip = Math.floor(u / 150), plot = Math.floor((v + (strip & 1) * 60) / 115);
  return CROPS[Math.floor(Math.abs(Math.sin(strip * 127.1 + plot * 311.7) * 43758.5453) % 1 * CROPS.length)];
}

// Woods in clumps on the land: dark crowns, close together, a few hundred in all.
function woods() {
  const rnd = seeded(11), crown = new THREE.SphereGeometry(1, 12, 8), looks = ["#2c4424", "#35502a", "#3f5a2c", "#2f4a2c"].map((colour, i) => foliage(colour, 70 + i));
  const spots = looks.map(() => []), group = new THREE.Group(), place = new THREE.Object3D();
  for (let clump = 0; clump < 60; clump++) {
    const cx = MID[0] + (rnd() - 0.5) * 1300, cz = MID[1] + (rnd() - 0.5) * 1300, wide = 16 + rnd() * 55, many = 10 + Math.floor(rnd() * 44);
    for (let i = 0; i < many; i++) {
      const turn = rnd() * 6.2832, far = Math.sqrt(rnd()) * wide;
      spots[Math.floor(rnd() * looks.length)].push([cx + Math.cos(turn) * far, cz + Math.sin(turn) * far * 0.65, 3.4 + rnd() * 2.8, rnd() * 6.2832]);
    }
  }
  spots.forEach((list, k) => {
    const mesh = new THREE.InstancedMesh(crown, looks[k], list.length);
    list.forEach(([x, z, size, turn], i) => {
      place.position.set(x, ground(x, z) + size * 0.85, z);
      place.rotation.set(0, turn, 0);
      place.scale.set(size, size * 1.2, size);
      place.updateMatrix();
      mesh.setMatrixAt(i, place.matrix);
    });
    group.add(mesh);
  });
  return group;
}

function land() {
  const geometry = new THREE.PlaneGeometry(SPAN, SPAN, 200, 200).rotateX(-Math.PI / 2).translate(MID[0], 0, MID[1]), at = geometry.attributes.position;
  // Meadow in the hollows, darker wood on the slopes, bare ground on the tops.
  const tint = new Float32Array(at.count * 3), low = new THREE.Color(GRASS), wood = new THREE.Color("#3e6a3a"), top = new THREE.Color("#8d8a6e"), mix = new THREE.Color();
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), z = at.getZ(i), high = ground(x, z);
    at.setY(i, high);
    const k = Math.max(0, Math.min(1, (high + 3) / 16)), patch = 0.5 + 0.5 * Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.038 - 0.4);
    mix.copy(low).lerp(crop(x, z), 0.85).lerp(wood, Math.min(1, k * 1.2) * patch * 0.7).lerp(top, Math.max(0, k - 0.72) * 2.4);
    tint.set([mix.r, mix.g, mix.b], i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(tint, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, flat("#ffffff", { vertexColors: true }));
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
  const pilot = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1, 6, 14).rotateX(Math.PI / 2), flat("#2f5fd0"));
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
  studio.scene.add(land(), woods(), cloud, ...hoops, wing);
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
