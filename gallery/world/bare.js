// The T-pushing world as its rules hold it: a block, a pusher, a target, and nothing else.
import { THREE, Studio, flat, ground } from "./scenes/kit.js";
import { T, HERO } from "./rules.js";

// Whether the T stands between a camera at this height and the pusher.
function hidden(hero, block, ex, ez, height) {
  const c = Math.cos(block.a), s = Math.sin(block.a);
  for (let i = 1; i < 16; i++) {
    const t = i / 16;
    if (1.2 + (height - 1.2) * t > T.height + 0.25) break;
    const dx = hero.x + (ex - hero.x) * t - block.x, dy = hero.y + (ez - hero.y) * t - block.y;
    const lx = c * dx + s * dy, ly = -s * dx + c * dy;
    if (T.boxes.some(([cx, cy, hw, hd]) => Math.abs(lx - cx) < hw + 0.2 && Math.abs(ly - cy) < hd + 0.2)) return true;
  }
  return false;
}

export class Bare {
  constructor(canvas) {
    this.studio = new Studio(canvas);
    this.camera = this.studio.camera;
    const outline = new THREE.Shape(T.outline.map(([x, y]) => new THREE.Vector2(x, y)));
    this.block = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: T.height, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, T.height, 0), flat("#8d99a8"));
    // The pusher is the circle the rules collide with, stood up to the height of a person.
    this.hero = new THREE.Mesh(new THREE.CapsuleGeometry(HERO.r, 1.6 - 2 * HERO.r, 8, 20), flat("#3f6ce6"));
    this.goal = new THREE.Mesh(new THREE.ShapeGeometry(outline).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#c9efb9", side: THREE.DoubleSide }));
    this.studio.scene.add(ground(), this.goal, this.studio.mark(this.block, "green"), this.studio.mark(this.hero, "red"));
    this.eye = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.settled = false;
  }

  resize(width, height, ratio) {
    this.studio.size(width, height, ratio);
  }

  // Pose everything from the state. cam is { yaw }: the direction the camera looks along the ground.
  update(state, cam, dt) {
    const { hero, block, goal } = state;
    this.goal.position.set(goal.x, 0.03, goal.y);
    this.goal.rotation.y = -goal.a;
    this.goal.material.color.set(state.reached ? "#7dffa0" : "#c9efb9");
    this.block.position.set(block.x, 0, block.y);
    this.block.rotation.y = -block.a;
    this.hero.position.set(hero.x, 0.8, hero.y);

    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), ex = hero.x - fx * 9.5, ez = hero.y - fz * 9.5;
    // Rise until the T no longer hides the pusher.
    const height = [4, 5.5, 7.5, 10, 13].find(h => !hidden(hero, block, ex, ez, h)) || 13;
    const eye = new THREE.Vector3(ex, height, ez), look = new THREE.Vector3(hero.x + fx * 3.5, 2.1, hero.y + fz * 3.5);
    if (this.settled) {
      this.eye.lerp(eye, 1 - Math.exp(-6 * dt));
      this.look.lerp(look, 1 - Math.exp(-9 * dt));
    } else {
      this.eye.copy(eye);
      this.look.copy(look);
      this.settled = true;
    }
    this.camera.position.copy(this.eye);
    this.camera.lookAt(this.look);
  }

  // The same frame as object ids: pusher red, T green, everything else black.
  ids(on) {
    this.studio.ids(on);
  }

  lighten() {
    return false;
  }

  render() {
    this.studio.render();
  }
}
