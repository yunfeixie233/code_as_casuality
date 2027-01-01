// The town as its rules hold it: streets, boxes for houses, a light and a car.
import { THREE, tree, flat, ground } from "./kit.js";
import { CAR, TOWN, LIGHT, HOUSES, TREES } from "./drive.rules.js";

export const SETUP = { fog: [110, 520], sun: [2.25, 0.4], reach: 80, fov: 46 };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

function streets() {
  const group = new THREE.Group(), tar = flat("#414347"), { pitch, half, cols, rows } = TOWN, out = 70;
  const x0 = cols[0] * pitch - out, x1 = cols[cols.length - 1] * pitch + out, y0 = rows[0] * pitch - out, y1 = rows[rows.length - 1] * pitch + out;
  const lay = (x, z, wide, deep, height, look = tar) => {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(wide, deep).rotateX(-Math.PI / 2), look);
    strip.position.set(x, height, z);
    group.add(strip);
  };
  for (const i of cols) lay(i * pitch, (y0 + y1) / 2, 2 * half, y1 - y0, 0.03);
  for (const j of rows) lay((x0 + x1) / 2, j * pitch, x1 - x0, 2 * half, 0.045);
  lay(pitch - half / 2, LIGHT.stop, half, 0.5, 0.07, new THREE.MeshBasicMaterial({ color: "#f4f4ef" }));
  // Dashes down the middle of every street, two and a half metres of paint and four of tar. They are what tells
  // how fast the street goes by: plain tar looks the same at any speed.
  const dash = flat("#d8d5ca"), clear = (at, lines) => lines.every(n => Math.abs(at - n * pitch) > half + 1.5);
  for (const i of cols) for (let z = y0; z < y1; z += 6.5) if (clear(z + 1.25, rows)) lay(i * pitch, z + 1.25, 0.26, 2.5, 0.06, dash);
  for (const j of rows) for (let x = x0; x < x1; x += 6.5) if (clear(x + 1.25, cols)) lay(x + 1.25, j * pitch, 2.5, 0.26, 0.065, dash);
  return group;
}

// A wall with rows of dark windows, as a town house has. One picture serves every wall; `across` and `up` say how often it repeats.
function wall(colour, across, up) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  g.fillStyle = colour;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = "#4b4a48";
  g.fillRect(20, 14, 24, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(Math.max(1, Math.round(across)), Math.max(1, Math.round(up)));
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95, metalness: 0 });
}

function houses() {
  // The code says where a house stands and how big it is. Its walls are one of a few pale tones under a dark roof.
  const group = new THREE.Group(), tones = ["#d8cdb8", "#cfc3ab", "#dcd6c8", "#c9bda6", "#d4c8ae"], roof = flat("#6b5548");
  for (const [x, y, w, d, h, tone] of HOUSES) {
    const front = wall(tones[tone % tones.length], w / 3.2, h / 3.3), side = wall(tones[tone % tones.length], d / 3.2, h / 3.3);
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, roof, roof, front, front]);
    box.position.set(x + w / 2, h / 2, y + d / 2);
    group.add(box);
  }
  return group;
}

function trees() {
  const group = new THREE.Group();
  TREES.forEach(([x, y, size], i) => group.add(tree(x, y, 1.3 * size, i + 1)));
  return group;
}

// A pole with a three-lamp head over the lane. Which lamp is lit is the state of the light.
const LIT = { red: "#ff3b30", amber: "#ffb020", green: "#34e06a" }, DARK = "#2a2f38";
function signal() {
  const group = new THREE.Group(), metal = flat("#3b4250");
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6.6, 0.3), metal), arm = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.2, 0.2), metal);
  pole.position.set(LIGHT.x, 3.3, LIGHT.y);
  arm.position.set(LIGHT.x + 2.45, 6.5, LIGHT.y);
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.4, 0.4), flat("#1f242d"));
  head.position.set(LIGHT.x + 4.6, 5.3, LIGHT.y);
  group.add(pole, arm, head);
  group.userData.lamps = Object.fromEntries(["red", "amber", "green"].map((name, i) => {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 14), new THREE.MeshBasicMaterial({ color: DARK, fog: false }));
    lamp.position.set(LIGHT.x + 4.6, 6.35 - i * 1.05, LIGHT.y - 0.16);
    group.add(lamp);
    return [name, lamp];
  }));
  return group;
}

// Two boxes on four wheels: a body and a cabin set back on it, so the front can be told from the back. It points along +x.
function car() {
  const group = new THREE.Group(), paint = flat("#e23a2e");
  const body = new THREE.Mesh(new THREE.BoxGeometry(CAR.long, 0.62, CAR.wide), paint), cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.56, CAR.wide - 0.24), paint);
  body.position.y = 0.66;
  cabin.position.set(-0.45, 1.25, 0);
  group.add(body, cabin);
  for (const x of [-1.3, 1.3]) for (const z of [-0.86, 0.86]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 16).rotateX(Math.PI / 2), flat("#1d1f23"));
    wheel.position.set(x, 0.34, z);
    group.add(wheel);
  }
  return group;
}

export function build(studio) {
  const light = studio.mark(signal(), "green"), red = studio.mark(car(), "red");
  // Paved ground between the streets and the houses.
  studio.scene.add(ground(1400, "#9c968a", 40, 0.12), streets(), houses(), trees(), light, red);
  let yaw = null;

  return {
    reset() { yaw = null; },
    // row is [tick, x, y, heading, speed, wheel, light, gas, brake, steer].
    pose(row, rows, i, dt) {
      const [, x, y, h, , , lit] = row;
      red.position.set(x, 0, y);
      red.rotation.y = -h;
      for (const [name, lamp] of Object.entries(light.userData.lamps)) lamp.material.color.set(name === lit ? LIT[name] : DARK);
      // The camera swings round behind the car a little late, so a turn shows the car's side.
      yaw = yaw === null ? h : yaw + wrap(h - yaw) * (1 - Math.exp(-3.4 * dt));
      const fx = Math.cos(yaw), fz = Math.sin(yaw);
      // A low view from two car lengths behind, as a camera car films another.
      studio.camera.position.set(x - fx * 10.5, 1.8, y - fz * 10.5);
      studio.camera.lookAt(x + fx * 8, 1.3, y + fz * 8);
    },
  };
}
