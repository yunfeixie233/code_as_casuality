// What every draft is made of: a sun that casts shadows, a sky that pales towards the horizon, plain shapes.
// A draft says where things are and how the light falls on them. What the world looks like is the video model's to paint.
import * as THREE from "../vendor/three.module.min.js";
export { THREE };

export const SKY = "#d3e0e8", GRASS = "#6d7f3c";
export const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0, ...extra });

export function seeded(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// One colour that drifts a little from place to place, as mown grass or old stone does. It repeats every `every` metres.
export function mottled(colour, span, every = 90, depth = 0.16) {
  const size = 256, canvas = document.createElement("canvas"), rnd = seeded(5);
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d"), image = g.createImageData(size, size), base = new THREE.Color(colour).convertLinearToSRGB();
  const waves = Array.from({ length: 14 }, () => [Math.round(1 + rnd() * 5) * (rnd() < 0.5 ? -1 : 1), Math.round(1 + rnd() * 5), rnd() * 6.2832]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0;
    for (const [u, w, p] of waves) v += Math.sin((x * u + y * w) * 6.2832 / size + p);
    const gain = 1 + depth * v / 5, at = 4 * (y * size + x);
    image.data.set([base.r * gain * 255, base.g * (1 + (gain - 1) * 0.8) * 255, base.b * gain * 255, 255], at);
  }
  g.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(span / every, span / every);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 1, metalness: 0 });
}

export function ground(span = 1400, colour = GRASS, every = 90, depth = 0.16) {
  return new THREE.Mesh(new THREE.PlaneGeometry(span, span).rotateX(-Math.PI / 2), mottled(colour, span, every, depth));
}

// Leaves as a crown shows them from across a street: one dark mass, flecked with clumps a little lighter and darker.
export function foliage(colour, seed) {
  const size = 128, canvas = document.createElement("canvas"), rnd = seeded(seed);
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  g.fillStyle = colour;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 420; i++) {
    const light = rnd() < 0.45, x = rnd() * size, y = rnd() * size, r = 1.5 + rnd() * 5;
    g.fillStyle = light ? `rgba(196,214,120,${0.05 + rnd() * 0.12})` : `rgba(8,18,6,${0.08 + rnd() * 0.2})`;
    // Drawn again one tile over wherever it crosses an edge, so the picture repeats without a line.
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      g.beginPath();
      g.arc(x + dx, y + dy, r, 0, 6.2832);
      g.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 2);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 1, metalness: 0 });
}

// A tree as a camera sees one from afar: a dark, uneven mass of leaves on a thin trunk. No two are alike.
const LEAVES = ["#2c4424", "#35502a", "#3f5a2c", "#2f4a2c", "#465f31"].map((colour, i) => foliage(colour, 40 + i)), BARK = flat("#43362a");
export function tree(x, z, size = 1, seed = 1) {
  const rnd = seeded(seed * 7919 + 13), group = new THREE.Group(), leaf = LEAVES[Math.floor(rnd() * LEAVES.length)];
  const high = (2.2 + rnd() * 1.2) * size, trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * size, 0.16 * size, high, 7), BARK);
  trunk.position.y = high / 2;
  group.add(trunk);
  for (let lobe = 0, lobes = 3 + Math.floor(rnd() * 3); lobe < lobes; lobe++) {
    // A sphere whose corners share their points, so light falls on it as on one rounded mass and not on facets.
    const geometry = new THREE.SphereGeometry(1, 26, 18), at = geometry.attributes.position, phase = [rnd() * 6.3, rnd() * 6.3, rnd() * 6.3];
    // Bumps of a few sizes push the surface in and out; the smallest are the clumps of leaves at its edge.
    for (let i = 0; i < at.count; i++) {
      const px = at.getX(i), py = at.getY(i), pz = at.getZ(i);
      const bump = 1 + 0.16 * Math.sin(px * 3.1 + phase[0]) * Math.sin(py * 2.7 + phase[1]) + 0.12 * Math.sin(pz * 4.3 + phase[2]) + 0.08 * Math.sin((px + py + pz) * 7.1 + phase[0])
        + 0.045 * Math.sin(px * 15 + phase[1]) * Math.sin(py * 13 + phase[2]) * Math.sin(pz * 14 + phase[0]);
      at.setXYZ(i, px * bump, py * bump, pz * bump);
    }
    geometry.computeVertexNormals();
    const part = new THREE.Mesh(geometry, leaf), wide = (1.1 + rnd() * 0.7) * size;
    part.scale.set(wide, wide * (0.75 + rnd() * 0.4), wide);
    part.position.set((rnd() - 0.5) * 1.5 * size, high + (0.2 + rnd() * 1.3) * size, (rnd() - 0.5) * 1.5 * size);
    group.add(part);
  }
  group.position.set(x, 0, z);
  return group;
}

const IDS = Object.fromEntries(Object.entries({ red: "#ff0000", green: "#00ff00", blue: "#0000ff", black: "#000000" })
  .map(([name, color]) => [name, new THREE.MeshBasicMaterial({ color, fog: false, side: THREE.DoubleSide, toneMapped: false })]));

// The sky as a dome round the camera: deep overhead, pale and warm at the horizon.
function dome(high, low) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { high: { value: new THREE.Color(high) }, low: { value: new THREE.Color(low) } },
    vertexShader: "varying float up; void main() { up = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 high; uniform vec3 low; varying float up; void main() { gl_FragColor = vec4(mix(low, high, pow(clamp(up, 0.0, 1.0), 0.55)), 1.0); }",
  }));
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  return sky;
}

export class Studio {
  // sun is [compass angle, height] in radians: where the light comes from. reach is how far round the view shadows fall.
  constructor(canvas, { fog = [80, 420], fov = 42, sun = [2.3, 0.62], reach = 70, sky = ["#5b8ec9", SKY] } = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(sky[1]);
    this.scene.fog = new THREE.Fog(sky[1], fog[0], fog[1]);
    this.camera = new THREE.PerspectiveCamera(fov, 640 / 384, 0.3, 3000);
    this.sky = dome(...sky);
    this.sun = new THREE.DirectionalLight("#fff1dc", 2.6);
    this.from = new THREE.Vector3(Math.cos(sun[0]) * Math.cos(sun[1]), Math.sin(sun[1]), Math.sin(sun[0]) * Math.cos(sun[1]));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 6 * reach });
    this.reach = reach;
    this.scene.add(this.sky, new THREE.HemisphereLight("#e6efff", "#9a9c88", 2.1), this.sun, this.sun.target);
    this.marks = new Map();
    this.unseen = new Set([this.sky]);
    this.kept = null;
  }

  size(width, height, ratio = 1) {
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  // Everything under `object` is painted in this colour in the id pass.
  mark(object, colour) {
    object.traverse(o => { if (o.isMesh) this.marks.set(o, IDS[colour]); });
    return object;
  }

  // Left out of the id pass: what is see-through and hides nothing.
  skip(...objects) {
    for (const o of objects) this.unseen.add(o);
  }

  // The same frame as object ids. What is not marked is painted black, so it still hides what stands behind it.
  ids(on) {
    if (on && !this.kept) {
      this.kept = new Map();
      this.haze = [this.scene.fog, this.scene.background];
      this.scene.fog = null;
      this.scene.background = IDS.black.color;
      for (const o of this.unseen) { this.kept.set(o, o.visible); o.visible = false; }
      this.scene.traverse(o => {
        if (!o.isMesh || this.unseen.has(o)) return;
        this.kept.set(o, o.material);
        o.material = this.marks.get(o) || IDS.black;
      });
    } else if (!on && this.kept) {
      for (const [o, was] of this.kept) typeof was === "boolean" ? o.visible = was : o.material = was;
      [this.scene.fog, this.scene.background] = this.haze;
      this.kept = null;
    }
  }

  render() {
    // Everything lit casts a shadow and takes one. The shadows are drawn round the place the camera looks at.
    this.scene.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial && !this.unseen.has(o)) o.castShadow = o.receiveShadow = true; });
    const ahead = this.camera.getWorldDirection(new THREE.Vector3()), at = this.camera.position.clone().addScaledVector(ahead, this.reach * 0.55);
    at.set(Math.round(at.x), Math.max(0, at.y - this.reach * 0.2), Math.round(at.z));
    this.sun.target.position.copy(at);
    this.sun.position.copy(at).addScaledVector(this.from, 3 * this.reach);
    this.sky.position.copy(this.camera.position);
    this.renderer.shadowMap.enabled = !this.kept;
    this.renderer.render(this.scene, this.camera);
  }
}
