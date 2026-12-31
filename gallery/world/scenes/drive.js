// The town as its rules hold it: streets, boxes for houses, a light and a car.
import { THREE, flat, ground } from "./kit.js";
import { CAR, TOWN, LIGHT, HOUSES } from "./drive.rules.js";

export const SETUP = { fog: [90, 420] };
const WALLS = ["#f0d4c0", "#efe2b4", "#c9def0", "#d2e8ca", "#e8cfe2"];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

function streets() {
  const group = new THREE.Group(), tar = flat("#6c7380"), { pitch, half, cols, rows } = TOWN, out = 70;
  const x0 = cols[0] * pitch - out, x1 = cols[cols.length - 1] * pitch + out, y0 = rows[0] * pitch - out, y1 = rows[rows.length - 1] * pitch + out;
  const lay = (x, z, wide, deep, height, look = tar) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(wide, deep).rotateX(-Math.PI / 2), look);
    strip.position.set(x, height, z);
    group.add(strip);
  };
  for (const i of cols) lay(i * pitch, (y0 + y1) / 2, 2 * half, y1 - y0, 0.03);
  for (const j of rows) lay((x0 + x1) / 2, j * pitch, x1 - x0, 2 * half, 0.045);
  lay(pitch - half / 2, LIGHT.stop, half, 0.5, 0.07, new THREE.MeshBasicMaterial({ color: "#f4f4ef" }));
  return group;
}

function houses() {
  const group = new THREE.Group(), walls = WALLS.map(c => flat(c));
  for (const [x, y, w, d, h, c] of HOUSES) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), walls[c]);
    box.position.set(x + w / 2, h / 2, y + d / 2);
    group.add(box);
  }
  return group;
}

// A pole with one lamp on a dark plate over the lane. The lamp's colour is the state of the light.
function signal() {
  const group = new THREE.Group(), metal = flat("#3b4250");
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6.4, 0.3), metal), arm = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.2, 0.2), metal);
  pole.position.set(LIGHT.x, 3.2, LIGHT.y);
  arm.position.set(LIGHT.x + 2.45, 6.3, LIGHT.y);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 0.3), flat("#1f242d"));
  plate.position.set(LIGHT.x + 4.6, 5.6, LIGHT.y);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.56, 20, 14), new THREE.MeshBasicMaterial({ color: "#ff3b30", fog: false }));
  lamp.position.set(LIGHT.x + 4.6, 5.6, LIGHT.y - 0.12);
  group.add(pole, arm, plate, lamp);
  group.userData.lamp = lamp;
  return group;
}

// Two boxes: a body and a cabin set back on it, so the front can be told from the back. It points along +x.
function car() {
  const group = new THREE.Group(), paint = flat("#e23a2e");
  const body = new THREE.Mesh(new THREE.BoxGeometry(CAR.long, 0.62, CAR.wide), paint), cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.56, CAR.wide - 0.24), paint);
  body.position.y = 0.61;
  cabin.position.set(-0.45, 1.2, 0);
  group.add(body, cabin);
  return group;
}

export function build(studio) {
  const light = studio.mark(signal(), "green"), red = studio.mark(car(), "red");
  studio.scene.add(ground(), streets(), houses(), light, red);
  let yaw = null;

  return {
    reset() { yaw = null; },
    // row is [tick, x, y, heading, speed, wheel, light, gas, brake, steer].
    pose(row, rows, i, dt) {
      const [, x, y, h, , , lit] = row;
      red.position.set(x, 0, y);
      red.rotation.y = -h;
      light.userData.lamp.material.color.set(lit === "green" ? "#34e06a" : "#ff3b30");
      // The camera swings round behind the car a little late, so a turn shows the car's side.
      yaw = yaw === null ? h : yaw + wrap(h - yaw) * (1 - Math.exp(-3.4 * dt));
      const fx = Math.cos(yaw), fz = Math.sin(yaw);
      studio.camera.position.set(x - fx * 9.5, 4.3, y - fz * 9.5);
      studio.camera.lookAt(x + fx * 5, 1.3, y + fz * 5);
    },
  };
}
