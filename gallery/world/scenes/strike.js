// The fight as its rules hold it: a moor in a thunderstorm, a creature of cracked rock with fire in it, a sword hand,
// and the pit the creature leaves.
import { THREE, flat, mottled, seeded } from "./kit.js";
import { HZ, HERO, FOE, PIT, dug, thrown, flashes } from "./strike.rules.js";

// No sun: a little cold light from high in the clouds, and the rain's haze close by.
export const SETUP = { fog: [10, 170], fov: 62, sun: [-2.05, 1], reach: 40, sky: ["#161c26", "#4d5661"] };
const MID = [4, 2], LEVEL = 24, FINE = 19, HAZE = new THREE.Color(SETUP.sky[1]), LIT = new THREE.Color("#c3cfdf");
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi)), ease = k => k * k * (3 - 2 * k);

// A rounded mass with bumps of a few sizes on it, as a boulder or a clod of earth has. No two are alike.
function lump(seed, rough = 0.16, cuts = [22, 16]) {
  const geometry = new THREE.SphereGeometry(1, ...cuts), at = geometry.attributes.position, rnd = seeded(seed), phase = [rnd() * 6.3, rnd() * 6.3, rnd() * 6.3];
  for (let i = 0; i < at.count; i++) {
    const px = at.getX(i), py = at.getY(i), pz = at.getZ(i);
    const bump = 1 + rough * (Math.sin(px * 2.9 + phase[0]) * Math.sin(py * 2.3 + phase[1]) + 0.7 * Math.sin(pz * 3.7 + phase[2])
      + 0.45 * Math.sin((px - py + pz) * 6.1 + phase[1]) + 0.25 * Math.sin(px * 11 + phase[2]) * Math.sin(pz * 12 + phase[0]));
    at.setXYZ(i, px * bump, py * bump, pz * bump);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// How high the land lies: level where the fight is, rising to low hills all round.
function lie(x, z) {
  const out = ease(clamp((Math.hypot(x - MID[0], z - MID[1]) - LEVEL) / 60, 0, 1));
  return out * (7 + 5 * Math.sin(x * 0.031 + 1.3) * Math.cos(z * 0.027 - 0.4) + 3 * Math.sin((x + z) * 0.052));
}

// The moor as one sheet, finely divided where the fight is so that a pit can be dug into it.
function moor() {
  const ticks = [], positions = [], uvs = [], index = [], soft = [];
  for (let v = -300; v < -FINE; v += 8) ticks.push(v);
  for (let v = -FINE; v <= FINE + 1e-6; v += 0.25) ticks.push(v);
  for (let v = FINE + 5; v <= 300; v += 8) ticks.push(v);
  const n = ticks.length;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = MID[0] + ticks[i], z = MID[1] + ticks[j];
    if (Math.abs(ticks[i]) <= FINE && Math.abs(ticks[j]) <= FINE) soft.push(positions.length / 3);
    positions.push(x, lie(x, z), z);
    uvs.push(x / 44, z / 44);
    if (i && j) index.push(j * n + i - n - 1, j * n + i - 1, j * n + i - n, j * n + i - n, j * n + i - 1, j * n + i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const land = new THREE.Mesh(geometry, mottled("#47532f", 1, 1, 0.3));
  Object.assign(land.userData, { soft, level: soft.map(v => positions[3 * v + 1]) });
  return land;
}

// What lies about on the moor: shallow puddles near the fight and boulders further out.
function strewn() {
  const rnd = seeded(31), place = new THREE.Object3D(), group = new THREE.Group();
  const pools = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), flat("#69747f", { roughness: 0.28 }), 46);
  for (const [mesh, reach] of [[pools, 30]]) {
    mesh.userData.at = [];
    for (let i = 0; i < mesh.count; i++) {
      const turn = rnd() * 6.2832, far = Math.sqrt(rnd()) * reach, x = MID[0] + Math.cos(turn) * far, z = MID[1] + Math.sin(turn) * far;
      place.position.set(x, lie(x, z) + 0.012, z);
      place.rotation.set(0, rnd() * 6.3, 0);
      place.scale.set(0.5 + rnd() * 1.5, 1, 0.3 + rnd() * 0.8);
      place.updateMatrix();
      mesh.setMatrixAt(i, place.matrix);
      mesh.userData.at.push([x, z, place.matrix.clone()]);
    }
    group.add(mesh);
  }
  const stone = flat("#4b4e52", { roughness: 0.6 });
  for (let i = 0; i < 40; i++) {
    const turn = rnd() * 6.2832, far = 14 + rnd() * rnd() * 60, x = MID[0] + Math.cos(turn) * far, z = MID[1] + Math.sin(turn) * far, size = 0.35 + rnd() * rnd() * 1.9;
    const rock = new THREE.Mesh(lump(200 + i, 0.14, [24, 16]), stone);
    rock.position.set(x, lie(x, z) + size * 0.22, z);
    rock.scale.set(size * (0.8 + rnd() * 0.7), size * (0.5 + rnd() * 0.4), size * (0.8 + rnd() * 0.7));
    rock.rotation.y = rnd() * 6.3;
    group.add(rock);
  }
  Object.assign(group.userData, { loose: [pools] });
  return group;
}

// The clouds: a low, dark, uneven ceiling that pales towards the horizon.
function clouds() {
  const size = 512, canvas = document.createElement("canvas"), rnd = seeded(9);
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  g.fillStyle = "#2a313a";
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 300; i++) {
    const x = rnd() * size, y = rnd() * size * 0.52, r = 14 + rnd() * 60, shade = g.createRadialGradient(x, y, 0, x, y, r), dark = rnd() < 0.6;
    shade.addColorStop(0, dark ? `rgba(12,15,21,${0.2 + rnd() * 0.3})` : `rgba(118,128,142,${0.1 + rnd() * 0.2})`);
    shade.addColorStop(1, dark ? "rgba(12,15,21,0)" : "rgba(118,128,142,0)");
    g.fillStyle = shade;
    // Drawn again one picture over, so the ceiling closes without a seam.
    for (const dx of [-size, 0, size]) {
      g.setTransform(1, 0, 0, 1, dx, 0);
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  const low = g.createLinearGradient(0, size * 0.36, 0, size * 0.5);
  low.addColorStop(0, "rgba(77,86,97,0)");
  low.addColorStop(1, "rgba(77,86,97,1)");
  g.fillStyle = low;
  g.fillRect(0, size * 0.36, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.set(2, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2200, 32, 16), new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -0.5;
  sky.frustumCulled = false;
  return sky;
}

// One fork of lightning, far off: a broken line from the clouds to the ground with a branch or two.
function fork(seed) {
  const rnd = seeded(seed), group = new THREE.Group(), white = new THREE.MeshBasicMaterial({ color: "#f6f8ff", fog: false, side: THREE.DoubleSide });
  const line = (x, y, wide, twigs) => {
    while (y > 20) {
      const nx = x + (rnd() - 0.5) * 80, ny = y - 24 - rnd() * 44, piece = new THREE.Mesh(new THREE.PlaneGeometry(wide, Math.hypot(nx - x, ny - y) + wide), white);
      piece.position.set((x + nx) / 2, (y + ny) / 2, 0);
      piece.rotation.z = Math.atan2(x - nx, y - ny) * -1;
      group.add(piece);
      if (twigs && rnd() < 0.25) line(nx, ny, wide * 0.5, false);
      [x, y] = [nx, ny];
      if (!twigs && rnd() < 0.3) break;
    }
  };
  line(0, 540, 4.5, true);
  return group;
}

// Glowing cracks, as they run over rock with fire inside it.
function cracks() {
  const size = 256, canvas = document.createElement("canvas"), rnd = seeded(17);
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, size, size);
  g.strokeStyle = "#fff";
  g.shadowColor = "#fff";
  g.lineCap = "round";
  for (let i = 0; i < 9; i++) {
    let x = rnd() * size, y = rnd() * size, way = rnd() * 6.3;
    g.lineWidth = 1 + rnd() * 2;
    g.shadowBlur = 3;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0, steps = 4 + rnd() * 7; k < steps; k++) {
      way += (rnd() - 0.5) * 1.8;
      x += Math.cos(way) * (9 + rnd() * 16);
      y += Math.sin(way) * (9 + rnd() * 16);
      g.lineTo(x, y);
    }
    g.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// The creature from where it stands: [name, [ahead, up, to its right] of the centre, and its half-sizes the same way].
const BODY = [
  ["leg", [0, 0.55, -0.37], [0.3, 0.62, 0.29]], ["leg", [0, 0.55, 0.37], [0.3, 0.62, 0.29]],
  ["hips", [0, 1.12, 0], [0.4, 0.32, 0.56]], ["chest", [0.06, 1.8, 0], [0.56, 0.64, 0.8]], ["head", [0.3, 2.44, 0], [0.31, 0.27, 0.29]],
  ["arm", [0.08, 1.4, -0.99], [0.27, 0.8, 0.27]], ["arm", [0.08, 1.4, 0.99], [0.27, 0.8, 0.27]],
];
const HOT = new THREE.MeshBasicMaterial({ color: "#fff3d2", fog: false }), DULL = new THREE.Color("#8c300d"), BRIGHT = new THREE.Color("#ffd76a"), FLAME = new THREE.Color("#ff7a1c"), SOOT = new THREE.Color("#4d2412");

// Rough masses of dark rock with fire in the cracks. Legs and arms hang from pivots so that they can swing.
function golem() {
  const group = new THREE.Group(), skin = mottled("#343130", 1, 1, 0.34), fire = new THREE.MeshBasicMaterial({ color: DULL.clone(), fog: false }), parts = [];
  Object.assign(skin, { roughness: 0.5, emissiveMap: cracks(), emissive: new THREE.Color("#ff6a1a"), emissiveIntensity: 0.9 });
  BODY.forEach(([name, at, half], k) => {
    const hung = name === "leg" || name === "arm", top = at[1] + half[1] - 0.12, pivot = new THREE.Group(), mesh = new THREE.Mesh(lump(60 + k, 0.11, [36, 26]), skin);
    mesh.scale.set(...half);
    pivot.position.set(at[0], hung ? top : at[1], at[2]);
    mesh.position.y = hung ? at[1] - top : 0;
    pivot.add(mesh);
    group.add(pivot);
    parts.push({ name, pivot, mesh, side: Math.sign(at[2]) });
  });
  // The fire shows in a hollow in its chest and in its two eyes.
  const heart = new THREE.Mesh(lump(90, 0.2, [12, 8]), fire), light = new THREE.PointLight("#ff7a2a", 0, 18, 1.6);
  heart.scale.set(0.13, 0.26, 0.24);
  heart.position.set(0.55, 1.74, 0);
  light.position.set(1.1, 1.7, 0);
  group.add(heart, light);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), fire);
    eye.position.set(0.59, 2.47, side * 0.11);
    group.add(eye);
    parts.push({ name: "eye", mesh: eye });
  }
  parts.push({ name: "heart", mesh: heart });
  Object.assign(group.userData, { parts, skin, fire, light });
  return group;
}

// What the fighter sees of themself: a sleeve and a gloved hand at the lower right, holding a sword with a blade of pale blue crystal.
function sword() {
  const hand = new THREE.Group(), crystal = flat("#c2eff7", { roughness: 0.22, emissive: new THREE.Color("#3fb9d8"), emissiveIntensity: 0.4 });
  const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.031, 0.54, 4), crystal), guard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.026, 0.03), flat("#6f7680", { roughness: 0.4, metalness: 0.4 }));
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.13, 8), flat("#2e2620")), fist = new THREE.Mesh(lump(5, 0.1, [10, 8]), flat("#3a2b20"));
  blade.scale.z = 0.36;
  blade.position.y = 0.36;
  guard.position.y = 0.085;
  fist.scale.set(0.05, 0.058, 0.055);
  hand.add(blade, guard, grip, fist);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1, 10).rotateX(Math.PI / 2), flat("#39424d"));
  return { hand, arm };
}

// The pit's own skin: scorched earth in the bowl, loose soil thrown out round it in rays, a few embers.
function pit() {
  const rings = 26, spokes = 56, positions = [], colours = [], index = [], rnd = seeded(77), dark = new THREE.Color("#17120f"), soil = new THREE.Color("#3d2e20"), tone = new THREE.Color(), group = new THREE.Group();
  const edge = turn => PIT.wide * (1.45 + 0.28 * Math.sin(turn * 5 + 1) + 0.17 * Math.sin(turn * 11 + 2.2) + 0.1 * Math.sin(turn * 17));
  for (let i = 0; i <= rings; i++) for (let j = 0; j < spokes; j++) {
    const turn = j / spokes * 6.2832, far = i / rings * edge(turn);
    positions.push(Math.cos(turn) * far, dug(far) + (i === rings ? 0.012 : 0.04 + 0.06 * rnd() * Math.min(1, far / PIT.wide)), Math.sin(turn) * far);
    tone.copy(dark).lerp(soil, clamp((far / PIT.wide - 0.5) / 0.6, 0, 1)).multiplyScalar(0.8 + rnd() * 0.4);
    colours.push(tone.r, tone.g, tone.b);
    if (i < rings) {
      const a = i * spokes + j, b = i * spokes + (j + 1) % spokes;
      index.push(a, a + spokes, b, b, a + spokes, b + spokes);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  group.add(new THREE.Mesh(geometry, flat("#ffffff", { vertexColors: true, side: THREE.DoubleSide })));
  const glow = new THREE.MeshBasicMaterial({ color: "#ff7b24", fog: false });
  for (let i = 0; i < 10; i++) {
    const turn = rnd() * 6.2832, far = rnd() * PIT.wide * 0.8, ember = new THREE.Mesh(lump(120 + i, 0.25, [8, 6]), glow);
    ember.position.set(Math.cos(turn) * far, dug(far) + 0.07, Math.sin(turn) * far);
    ember.scale.setScalar(0.05 + rnd() * 0.09);
    group.add(ember);
  }
  group.userData.glow = glow;
  return group;
}

// The hand through one swing: at rest, drawn back to the upper right, cut down to the lower left, and back. [x, y, z] in front of the eyes and [x, y, z] turns.
const POSES = [[[0.4, -0.33, -0.66], [-0.9, 0, 0.14]], [[0.45, -0.08, -0.55], [0.15, 0, -0.75]], [[-0.14, -0.31, -0.64], [-1.3, 0, 1.2]], [[0.4, -0.33, -0.66], [-0.9, 0, 0.14]]];
const STOPS = [0, 0.26, 0.6, 1], ELBOW = new THREE.Vector3(0.44, -0.6, -0.08), AXIS = new THREE.Vector3(0, 0, 1), DROPS = 560;

export function build(studio) {
  const land = moor(), about = strewn(), sky = clouds(), foe = studio.mark(golem(), "red"), hole = studio.mark(pit(), "green"), rig = new THREE.Group(), { hand, arm } = sword();
  const { parts, skin, fire, light } = foe.userData, forks = [3, 11, 23].map(fork);
  rig.add(studio.mark(new THREE.Group().add(hand, arm), "blue"));
  // Rain as the eye catches it: short bright streaks, new ones in every frame.
  const rain = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(DROPS * 6), 3)), new THREE.LineBasicMaterial({ color: "#d2dce8", transparent: true, opacity: 0.3, fog: false }));
  rain.frustumCulled = false;
  const glare = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), new THREE.MeshBasicMaterial({ color: "#fffdf2", transparent: true, depthTest: false, fog: false }));
  glare.position.z = -0.6;
  glare.renderOrder = 9;
  rig.add(rain, glare);
  // The blast: a ball of fire, the smoke that follows it, and the earth it throws.
  const fireball = new THREE.Mesh(lump(140, 0.22), new THREE.MeshBasicMaterial({ color: "#fff", transparent: true, fog: false })), flare = new THREE.PointLight("#ffb866", 0, 60, 1.4);
  const smoke = Array.from({ length: 8 }, (_, k) => new THREE.Mesh(lump(150 + k, 0.24, [14, 10]), flat("#2b2a2c", { transparent: true, depthWrite: false })));
  const clods = Array.from({ length: PIT.clods }, (_, k) => new THREE.Mesh(lump(170 + k, 0.26, [8, 6]), flat("#2a2018")));
  clods.forEach((clod, k) => clod.scale.setScalar(0.08 + 0.2 * ((k * 0.618) % 1)));
  studio.scene.add(land, about, sky, foe, hole, rig, fireball, flare, ...smoke, ...clods, ...forks);
  studio.skip(sky, rain, glare, ...smoke, ...forks);
  const hemi = studio.scene.children.find(o => o.isHemisphereLight);
  hemi.color.set("#a3b3ca");
  hemi.groundColor.set("#3d4339");
  studio.sun.color.set("#b9c6dc");
  studio.sun.intensity = 0.6;
  let trod = 0, stride = 0, before = null, open = null;

  // The pit is dug where the creature burst, and what lay there is gone with the ground.
  function dig(where) {
    const key = where ? where.join() : null, at = land.geometry.attributes.position, { soft, level } = land.userData;
    if (key === open) return;
    open = key;
    soft.forEach((v, k) => {
      const far = where ? Math.hypot(at.getX(v) - where[0], at.getZ(v) - where[1]) : Infinity;
      at.setY(v, level[k] + (far < 2.2 * PIT.wide ? dug(far) : 0));
    });
    at.needsUpdate = true;
    land.geometry.computeVertexNormals();
    for (const mesh of about.userData.loose) {
      mesh.userData.at.forEach(([x, z, matrix], i) => mesh.setMatrixAt(i, where && Math.hypot(x - where[0], z - where[1]) < 2.1 * PIT.wide ? matrix.clone().scale(new THREE.Vector3(0, 0, 0)) : matrix));
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    reset() { trod = 0; stride = 0; before = null; dig(null); },
    // row is [tick, x, y, heading, foe x, foe y, foe heading, blows, fuse, slide, daze, burst, swing, flash, ahead, side, hit].
    pose(row, rows, i) {
      const [tick, x, y, h, fx, fy, fh, hits, fuse, slide, daze, burst, swing, flash] = row, far = Math.hypot(fx - x, fy - y);
      // Steps are counted from the ground covered, the fighter's and the creature's own.
      if (before) {
        trod += Math.hypot(x - before[1], y - before[2]);
        if (!slide && !burst) stride += Math.hypot(fx - before[4], fy - before[5]);
      }
      before = row;

      // The creature: its fire burns up with its fuse, and through its last fuse it flashes white all over.
      const last = hits >= FOE.blows, hot = last && !slide && flashes(fuse), glow = last ? (slide ? 0.15 : 0.45 + 0.55 * fuse) : Math.min(1, fuse * 2.4);
      const walk = Math.sin(stride * 3.4), hurt = slide > 0 ? 1 : 0, reach = last ? 0 : Math.min(1, fuse * 4);
      foe.visible = !burst;
      foe.position.set(fx, 0.05 * Math.abs(Math.cos(stride * 3.4)), fy);
      foe.rotation.set(0, -fh, 0);
      // Knocked back it leans away from the blow; burning down it stands hunched and shakes.
      foe.rotateZ(0.3 * Math.min(1, slide / 4) + (!slide && daze > 0 && !last ? 0.07 * Math.sin(daze * 9) : 0) - (last && !slide ? 0.16 + 0.02 * Math.sin(tick * 1.9) : 0));
      skin.emissiveIntensity = 0.7 + 1.5 * glow;
      fire.color.copy(DULL).lerp(BRIGHT, glow);
      light.intensity = (hot ? 2.5 : 1) * (2 + 13 * glow);
      for (const part of parts) {
        part.mesh.material = hot ? HOT : part.name === "eye" || part.name === "heart" ? fire : skin;
        if (part.name === "leg") part.pivot.rotation.z = part.side * 0.45 * walk;
        if (part.name === "arm") part.pivot.rotation.z = hurt * 0.8 + reach * (1 + 0.1 * part.side) - part.side * 0.3 * walk * (1 - reach) * (1 - hurt);
      }

      // The blast and what it leaves.
      dig(burst ? [fx, fy] : null);
      hole.visible = burst > 0;
      hole.position.set(fx, 0, fy);
      hole.userData.glow.color.set("#ff7b24").multiplyScalar(0.45 + 1.2 * Math.exp(-burst * 0.6));
      fireball.visible = burst > 0 && burst < 1.05;
      fireball.position.set(fx, 0.9 + 2.4 * burst, fy);
      fireball.scale.setScalar(1.3 + 4.4 * (1 - Math.exp(-burst * 5)));
      fireball.rotation.set(burst, burst * 1.7, 0);
      // White at first, then yellow cooling to orange, then orange darkening to soot as it thins.
      fireball.material.color.set(burst < 0.1 ? "#fffbe8" : burst < 0.5 ? "#ffd65a" : "#ff7a1c").lerp(burst < 0.5 ? FLAME : SOOT, clamp((burst - (burst < 0.5 ? 0.1 : 0.5)) / 0.4, 0, 1));
      fireball.material.opacity = clamp((1.05 - burst) / 0.45, 0, 1);
      flare.position.set(fx, 2.2, fy);
      flare.intensity = burst ? 700 * Math.exp(-burst * 3.5) : 0;
      smoke.forEach((puff, k) => {
        const turn = k * 2.4, wide = 1.5 + 0.9 * burst + 0.25 * (k % 3);
        puff.visible = burst > 0.3 && burst < 3.6;
        puff.position.set(fx + Math.cos(turn) * (0.6 + 0.5 * burst) - 0.7 * burst, 1 + 0.75 * (k % 4) + (1.3 + 0.25 * (k % 3)) * burst, fy + Math.sin(turn) * (0.6 + 0.5 * burst) + 0.5 * burst);
        puff.scale.set(wide, wide * 0.85, wide);
        puff.rotation.y = turn + burst * 0.4;
        puff.material.opacity = 0.9 * clamp((burst - 0.3) / 0.35, 0, 1) * clamp((3.6 - burst) / 2.4, 0, 1);
      });
      clods.forEach((clod, k) => {
        const { at, down } = thrown(k, burst);
        clod.visible = burst > 0;
        clod.position.set(fx + at[0], at[1] + (down ? 0.04 : 0.3), fy + at[2]);
        clod.rotation.set(down ? k : burst * (3 + k % 4), k, 0);
      });

      // The storm: with each bolt the clouds, the haze and the light on the moor flare up.
      const base = burst ? 4 * Math.exp(-burst * 8) : 0;
      sky.material.color.setScalar(1 + 2.2 * flash + 0.6 * base);
      studio.scene.fog.color.copy(HAZE).lerp(LIT, Math.min(1, 0.75 * flash + 0.2 * base));
      studio.scene.background = studio.scene.fog.color;
      hemi.intensity = 1.15 * (1 + 2.6 * flash + base);
      rain.material.opacity = 0.3 + 0.3 * flash;
      // A bolt stands where the fighter was looking when it struck, a little to one side.
      let struck = i;
      while (struck > 0 && rows[struck - 1][13] > 0) struck--;
      forks.forEach((bolt, k) => {
        bolt.visible = flash > 0.5 && struck % 3 === k;
        if (!bolt.visible) return;
        const turn = rows[struck][3] + [0.36, -0.42, 0.3][k];
        bolt.position.set(x + Math.cos(turn) * 900, 0, y + Math.sin(turn) * 900);
        bolt.lookAt(x, 0, y);
      });

      // The eyes: on the creature while it stands, and down into the pit as the fighter comes up to it. The blast shakes them.
      const near = burst ? ease(clamp((9.5 - far) / 5.5, 0, 1)) : 0, quake = burst && burst < 0.9 ? 0.09 * Math.exp(-burst * 4.5) : 0;
      const eye = HERO.eye + 0.03 * Math.sin(trod * 4.4) + quake * Math.sin(burst * 61);
      studio.camera.position.set(x + quake * Math.sin(burst * 47), eye, y);
      studio.camera.up.set(0, 1, 0);
      studio.camera.lookAt(x + Math.cos(h) * 10, eye - 0.7 - 3.6 * near, y + Math.sin(h) * 10);
      sky.position.copy(studio.camera.position);
      rig.position.copy(studio.camera.position);
      rig.quaternion.copy(studio.camera.quaternion);
      glare.visible = burst > 0 && burst < 0.16;
      glare.material.opacity = 0.9 * clamp(1 - burst / 0.16, 0, 1);
      const rnd = seeded(tick * 13 + 5), drops = rain.geometry.attributes.position;
      for (let k = 0; k < DROPS; k++) {
        const deep = 1.5 + rnd() * 14, sx = (rnd() - 0.5) * 2.3 * deep, sy = (rnd() - 0.5) * 1.5 * deep, long = 0.35 + rnd() * 0.5;
        drops.setXYZ(2 * k, sx, sy, -deep);
        drops.setXYZ(2 * k + 1, sx + 0.22 * long, sy + long, -deep);
      }
      drops.needsUpdate = true;

      // Between two poses of the swing the hand moves evenly, fastest through the cut.
      const stage = swing > 0 ? Math.max(0, STOPS.findIndex(stop => stop > swing) - 1) : 0, part = swing > 0 ? (swing - STOPS[stage]) / (STOPS[stage + 1] - STOPS[stage]) : 0;
      const [from, to] = [POSES[stage], POSES[stage + 1]], mix = (a, b) => a + (b - a) * ease(part);
      hand.position.set(...from[0].map((v, k) => mix(v, to[0][k])));
      hand.position.y += 0.012 * Math.sin(trod * 4.4 + 1);
      hand.rotation.set(...from[1].map((v, k) => mix(v, to[1][k])));
      // The sleeve runs from the hand back to an elbow that stays where it is.
      arm.position.copy(hand.position).add(ELBOW).multiplyScalar(0.5);
      arm.scale.z = hand.position.distanceTo(ELBOW);
      arm.quaternion.setFromUnitVectors(AXIS, ELBOW.clone().sub(hand.position).normalize());
    },
  };
}
