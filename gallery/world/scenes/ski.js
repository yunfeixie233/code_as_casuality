// The run as its rules hold it: the snow, the firs beside it, the gates, the mountains across the valley and a pair of ski tips.
import { THREE, flat, foliage, seeded } from "./kit.js";
import { SKI, RUN, GATES, fall, ground } from "./ski.rules.js";

// A low sun from the front left: the firs lay long blue shadows across the run, and those tell the speed.
export const SETUP = { fog: [500, 5200], fov: 68, sun: [0.86, 0.4], reach: 85, sky: ["#3c74c0", "#d6e4f0"] };
const SNOW = "#f3f6fa", NEAR = { wide: 70, from: -30, to: 250 }, REACH = 0.95;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const ss = (a, b, v) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

// The ranges round the valley: a wall of summits across it and lower ones down both sides. Each is [x, d, height, reach].
const PEAKS = (() => {
  const rnd = seeded(31), list = [];
  for (let k = 0; k < 15; k++) list.push([-2700 + k * 386 + (rnd() - 0.5) * 240, 2050 + rnd() * 650, 330 + rnd() * 250, 430 + rnd() * 260]);
  for (const side of [-1, 1]) for (let k = 0; k < 6; k++) list.push([side * (980 + rnd() * 380), -150 + k * 370 + rnd() * 160, 200 + rnd() * 170, 340 + rnd() * 160]);
  return list;
})();

// A summit falls away steeply near its top and gently lower down, cut by gullies that run down from it.
function summits(x, d) {
  let sum = 0;
  for (const [px, pd, high, reach] of PEAKS) {
    const far = Math.hypot(x - px, d - pd), round = Math.atan2(d - pd, x - px);
    const gully = 0.84 + 0.16 * (1 - Math.abs(Math.sin(round * 4 + far * 0.004 + px)));
    sum += (high * gully / (1 + (far / reach) ** 2) ** 1.5) ** 3;
  }
  return Math.cbrt(sum);
}

// The whole mountain: the run, deep snow rising beside it, the valley below and the ranges around it.
function land(x, d) {
  const side = Math.max(0, Math.abs(x) - RUN.wide), lumps = 0.3 * Math.sin(x * 0.83 + 1.3) * Math.sin(d * 0.61) + 0.45 * Math.sin(x * 0.21 + d * 0.13) * Math.cos(d * 0.27 - 0.5);
  return ground(x, d) + 0.07 * side + lumps * ss(0, 6, side) - 85 * ss(240, 900, d)
    + summits(x, d) * Math.max(ss(240, 760, Math.abs(x)), ss(700, 1500, d));
}

// Groomed snow from above: the lanes the snowcat left, a few old tracks, and soft patches of harder and looser snow.
function piste() {
  const wide = 1024, high = 2048, canvas = document.createElement("canvas"), rnd = seeded(23);
  canvas.width = wide;
  canvas.height = high;
  const g = canvas.getContext("2d"), px = x => (x + NEAR.wide) / (2 * NEAR.wide) * wide, py = d => (d - NEAR.from) / (NEAR.to - NEAR.from) * high;
  g.fillStyle = SNOW;
  g.fillRect(0, 0, wide, high);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = rnd() < 0.5 ? `rgba(120,150,190,${0.03 + rnd() * 0.05})` : `rgba(255,255,255,${0.2 + rnd() * 0.3})`;
    g.beginPath();
    g.ellipse(px((rnd() - 0.5) * 2 * RUN.wide), rnd() * high, 8 + rnd() * 40, 20 + rnd() * 90, (rnd() - 0.5) * 0.5, 0, 6.2832);
    g.fill();
  }
  // One lane is as wide as the snowcat's tiller; its edges are low ridges that catch the light.
  for (let x = 2.4 - RUN.wide; x <= RUN.wide; x += 4.75) {
    g.fillStyle = "rgba(96,128,172,0.1)";
    g.fillRect(px(x) - 1, 0, 2, high);
    g.fillStyle = "rgba(255,255,255,0.5)";
    g.fillRect(px(x) + 1, 0, 1.5, high);
  }
  g.lineCap = "round";
  for (let track = 0; track < 22; track++) {
    const x0 = (rnd() - 0.5) * 1.6 * RUN.wide, swing = 2 + rnd() * 5, long = 26 + rnd() * 34, phase = rnd() * 6.2832, from = NEAR.from + rnd() * 200, to = from + 60 + rnd() * 160;
    for (const off of [-0.16, 0.16]) {
      g.strokeStyle = `rgba(88,118,165,${0.16 + rnd() * 0.14})`;
      g.lineWidth = 1.6;
      g.beginPath();
      for (let d = from; d <= to; d += 1.5) g[d === from ? "moveTo" : "lineTo"](px(clamp(x0 + swing * Math.sin(d / long * 6.2832 + phase), 1 - RUN.wide, RUN.wide - 1) + off), py(d));
      g.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function snow() {
  const cols = 2 * NEAR.wide, rows = NEAR.to - NEAR.from, geometry = new THREE.PlaneGeometry(1, 1, cols, rows), at = geometry.attributes.position, uv = geometry.attributes.uv;
  for (let i = 0; i < at.count; i++) {
    const x = (uv.getX(i) - 0.5) * 2 * NEAR.wide, d = NEAR.to - uv.getY(i) * rows;
    at.setXYZ(i, -x, land(x, d), d);
    uv.setXY(i, uv.getX(i), uv.getY(i));
  }
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: piste(), roughness: 0.9, metalness: 0, side: THREE.DoubleSide }));
}

// Everything beyond the run, coarse: forest up to the tree line, rock where it is steep, snow above.
function ranges() {
  const span = 6400, geometry = new THREE.PlaneGeometry(span, span, 170, 170).rotateX(-Math.PI / 2).translate(0, 0, 1300), at = geometry.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = -at.getX(i), d = at.getZ(i), close = (1 - ss(NEAR.wide - 12, NEAR.wide + 30, Math.abs(x))) * ss(NEAR.from - 60, NEAR.from - 10, d) * (1 - ss(NEAR.to - 20, NEAR.to + 60, d));
    at.setY(i, land(x, d) - 5 * close);
  }
  geometry.computeVertexNormals();
  const normal = geometry.attributes.normal, tint = new Float32Array(at.count * 3), mix = new THREE.Color();
  const white = new THREE.Color(SNOW), wood = new THREE.Color("#2c3d33"), rock = new THREE.Color("#7c8088");
  for (let i = 0; i < at.count; i++) {
    const x = -at.getX(i), d = at.getZ(i), high = at.getY(i), line = 60 + 45 * Math.sin(x * 0.004 + d * 0.003);
    mix.copy(white).lerp(wood, (1 - ss(line - 40, line + 40, high)) * (0.7 + 0.3 * Math.sin(x * 0.02 + 1) * Math.cos(d * 0.017)) * 0.92).lerp(rock, ss(0.3, 0.52, 1 - normal.getY(i)) * ss(line - 20, line + 60, high) * 0.85);
    tint.set([mix.r, mix.g, mix.b], i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(tint, 3));
  return new THREE.Mesh(geometry, flat("#ffffff", { vertexColors: true }));
}

// Several shapes as one, so that a thousand firs are a handful of draws.
function merged(parts) {
  const arrays = { position: [], normal: [], uv: [] };
  for (const [geometry, matrix] of parts) {
    const one = geometry.toNonIndexed().applyMatrix4(matrix);
    for (const name in arrays) arrays[name].push(...one.attributes[name].array);
  }
  const all = new THREE.BufferGeometry();
  for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2]]) all.setAttribute(name, new THREE.Float32BufferAttribute(arrays[name], size));
  return all;
}

// A fir as a camera sees one from the run: dark skirts of branches, none quite level, with snow lying on them in clumps.
function fir(seed) {
  const rnd = seeded(seed), green = [], white = [], place = new THREE.Object3D();
  const put = (x, y, z, scale, tilt = [0, 0]) => {
    place.position.set(x, y, z);
    place.rotation.set(tilt[0], rnd() * 6.2832, tilt[1]);
    place.scale.set(...scale);
    place.updateMatrix();
    return place.matrix.clone();
  };
  green.push([new THREE.CylinderGeometry(0.14, 0.22, 2.4, 7), put(0, 1.2, 0, [1, 1, 1])]);
  for (let tier = 0, tiers = 7; tier < tiers; tier++) {
    const wide = 2.5 * (1 - tier / (tiers + 0.7)) * (0.86 + rnd() * 0.28), high = 2.3 + rnd() * 0.5, y = 1.4 + tier * 1.32, lean = [(rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3];
    green.push([new THREE.ConeGeometry(wide, high, 18), put(lean[0], y + high / 2, lean[1], [0.9 + rnd() * 0.2, 1, 0.9 + rnd() * 0.2], [(rnd() - 0.5) * 0.16, (rnd() - 0.5) * 0.16])]);
    for (let clump = 0, clumps = 3 + Math.floor(rnd() * 4); clump < clumps; clump++) {
      const out = wide * (0.38 + rnd() * 0.42), turn = rnd() * 6.2832, big = wide * (0.2 + rnd() * 0.2);
      white.push([new THREE.SphereGeometry(1, 7, 5), put(lean[0] + Math.cos(turn) * out, y + high * (1 - out / wide) + 0.05, lean[1] + Math.sin(turn) * out, [big, big * 0.4, big * (0.7 + rnd() * 0.5)], [0.35 * Math.sin(turn), -0.35 * Math.cos(turn)])]);
    }
  }
  return [merged(green), merged(white)];
}

function forest() {
  const rnd = seeded(7), group = new THREE.Group(), kinds = [fir(1), fir(2), fir(3)], spots = kinds.map(() => []), place = new THREE.Object3D();
  const leaves = foliage("#22352a", 91), load = flat("#e9eef5");
  const plant = (x, d, size) => spots[Math.floor(rnd() * kinds.length)].push([x, d, size, rnd() * 6.2832]);
  // A row along each edge of the run with gaps in it, and the wood behind, thinning with distance.
  for (const side of [-1, 1]) for (let d = NEAR.from; d < NEAR.to + 60; d += 3.2 + rnd() * 4.5) if (rnd() < 0.82) plant(side * (RUN.wide + 2.5 + rnd() * 6), d, 0.75 + rnd() * 0.6);
  for (let i = 0; i < 950; i++) {
    const far = RUN.wide + 9 + rnd() ** 1.6 * 150;
    plant((rnd() < 0.5 ? -1 : 1) * far, NEAR.from - 30 + rnd() * 420, 0.7 + rnd() * 0.75);
  }
  // Below the net the run ends in trees.
  for (let i = 0; i < 90; i++) plant((rnd() - 0.5) * 2.4 * RUN.wide, RUN.net + 16 + rnd() ** 0.8 * 170, 0.8 + rnd() * 0.6);
  kinds.forEach(([green, white], k) => {
    const meshes = [new THREE.InstancedMesh(green, leaves, spots[k].length), new THREE.InstancedMesh(white, load, spots[k].length)];
    spots[k].forEach(([x, d, size, turn], i) => {
      place.position.set(-x, land(x, d) - 0.3, d);
      place.rotation.set(0, turn, 0);
      place.scale.set(size, size * (0.95 + 0.2 * Math.sin(i * 12.9)), size);
      place.updateMatrix();
      for (const mesh of meshes) mesh.setMatrixAt(i, place.matrix);
    });
    for (const mesh of meshes) mesh.frustumCulled = false;
    group.add(...meshes);
  });
  return group;
}

// A slalom gate: two poles and a panel of cloth between them.
function gate({ x, d, colour }) {
  const group = new THREE.Group(), cloth = flat(colour === "red" ? "#d3222a" : "#1c50c4", { side: THREE.DoubleSide });
  for (const off of [-0.5, 0.5]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 8), cloth);
    pole.position.set(off, 0.95, 0);
    group.add(pole);
  }
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.62), cloth);
  panel.position.y = 1.5;
  group.add(panel);
  group.position.set(-x, ground(x, d), d);
  return group;
}

// Marker poles down both edges, and an orange net across the foot of the run.
function fittings() {
  const group = new THREE.Group(), dark = flat("#23262b"), orange = flat("#e8641c", { side: THREE.DoubleSide });
  for (const side of [-1, 1]) for (let d = -10; d < RUN.net; d += 21) {
    const x = side * (RUN.wide - 0.6), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.7, 8), dark), top = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8), orange);
    pole.position.set(-x, ground(x, d) + 0.85, d);
    top.position.set(-x, ground(x, d) + 1.75, d);
    group.add(pole, top);
  }
  for (let x = -RUN.wide - 3; x < RUN.wide + 3; x += 3) {
    const net = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.25), orange), post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 8), dark);
    net.position.set(-(x + 1.5), (ground(x, RUN.net) + ground(x + 3, RUN.net)) / 2 + 0.75, RUN.net);
    post.position.set(-x, ground(x, RUN.net) + 0.8, RUN.net);
    group.add(net, post);
  }
  return group;
}

// What the skier sees of their own skis: the front of each, dark with a yellow tip turned up.
function skis() {
  const rig = new THREE.Group(), pair = [];
  for (const side of [-1, 1]) {
    const ski = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.022, 1.2), flat("#1d2026")), tip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.022, 0.24), flat("#f0b322"));
    body.position.set(0, 0.03, 0.6);
    tip.position.set(0, 0.06, 1.3);
    tip.rotation.x = -0.32;
    ski.add(body, tip);
    // Each ski turns about the boot, which is behind what the eyes see.
    ski.position.set(side * 0.17, 0, 0);
    rig.add(ski);
    pair.push(ski);
  }
  rig.userData.pair = pair;
  return rig;
}

export function build(studio) {
  const gates = GATES.map(gate), feet = studio.mark(skis(), "red");
  for (const one of gates) studio.mark(one, "green");
  // Snow throws the sky back into its own shadows.
  const air = studio.scene.children.find(o => o.isHemisphereLight);
  air.color.set("#c3d6fb");
  air.groundColor.set("#e3e9f3");
  air.intensity = 1.75;
  studio.scene.add(ranges(), snow(), forest(), fittings(), ...gates, feet);
  let yaw = null, plough = 0;

  return {
    reset() { yaw = null; plough = 0; },
    // row is [tick, x, d, heading, speed, edge, gates taken, steer, tuck, brake].
    pose(row, rows, i, dt) {
      const [, x, d, h, , edge, , , tuck, brake] = row;
      // The head turns with the skis a little late, and leans half as far as they do.
      yaw = yaw === null ? h : yaw + (h - yaw) * (1 - Math.exp(-6 * dt));
      plough += (brake - plough) * (1 - Math.exp(-7 * dt));
      const steep = Math.atan(fall(d)), down = steep * Math.cos(yaw) + 0.13, eye = SKI.eye - 0.22 * tuck;
      const ahead = [-Math.sin(yaw) * Math.cos(down), -Math.sin(down), Math.cos(yaw) * Math.cos(down)];
      // The eyes ride a little behind the boots, so the ski tips reach into the bottom of the picture.
      studio.camera.position.set(-(x - Math.sin(h) * 0.25), ground(x, d) + eye, d - Math.cos(h) * 0.25);
      studio.camera.up.set(0, 1, 0);
      studio.camera.lookAt(studio.camera.position.x + ahead[0], studio.camera.position.y + ahead[1], studio.camera.position.z + ahead[2]);
      studio.camera.rotateZ(-0.5 * edge);
      // The skis lie on the snow, point where they go and roll onto the edge that carves. In a snowplough the tips close.
      feet.position.set(-(x + Math.sin(h) * REACH), ground(x + Math.sin(h) * REACH, d + Math.cos(h) * REACH) + 0.02, d + Math.cos(h) * REACH);
      feet.rotation.set(steep * Math.cos(h), -h, -0.8 * edge, "YXZ");
      feet.userData.pair.forEach((ski, k) => { ski.rotation.y = (k ? 1 : -1) * -0.105 * plough; });
    },
  };
}
