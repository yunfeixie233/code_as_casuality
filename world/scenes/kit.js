// What every draft is made of: a plain sky, one light and flat colours.
// A draft says where things are and nothing more. How the world looks is left to the video model.
import * as THREE from "../vendor/three.module.min.js";
export { THREE };

export const SKY = "#bfdcf5", GRASS = "#84c25d";
export const flat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

export function seeded(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// The ground is one flat colour. Anything drawn on it would show through in the painted video.
export function ground(span = 1400) {
  return new THREE.Mesh(new THREE.PlaneGeometry(span, span).rotateX(-Math.PI / 2), flat(GRASS));
}

const IDS = Object.fromEntries(Object.entries({ red: "#ff0000", green: "#00ff00", blue: "#0000ff", black: "#000000" })
  .map(([name, color]) => [name, new THREE.MeshBasicMaterial({ color, fog: false, side: THREE.DoubleSide })]));

export class Studio {
  constructor(canvas, { fog = [80, 420], fov = 42 } = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = new THREE.Fog(SKY, fog[0], fog[1]);
    this.camera = new THREE.PerspectiveCamera(fov, 640 / 384, 0.3, 3000);
    const sun = new THREE.DirectionalLight("#ffffff", 1.7);
    sun.position.set(-0.46, 0.74, 0.49);
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#a3ad9a", 1.9), sun);
    this.marks = new Map();
    this.unseen = new Set();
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
    this.renderer.render(this.scene, this.camera);
  }
}
