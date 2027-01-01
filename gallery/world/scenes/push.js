// The T-pushing world as its rules hold it: a block, a pusher, a target, and trees to tell where the view looks.
import { THREE, flat, ground, mottled, tree } from "./kit.js";
import { T, HERO, TARGET, TREES, GOAL, VIEW, wrap } from "./push.rules.js";

export const SETUP = { fog: [120, 700], sun: [3.6, 0.5], fov: 41, reach: 60 };

// Trees stand round the field, with a thicker line of them farther out and low hills behind.
function scenery() {
  const group = new THREE.Group(), hill = flat("#5d7550");
  TREES.forEach(([x, y, size], i) => group.add(tree(x, y, 2.2 * size, i + 1)));
  for (let i = 0; i < 70; i++) {
    const a = i / 70 * Math.PI * 2 + 0.03 * Math.sin(i * 12.9), far = 78 + 14 * Math.sin(i * 7.3) + 8 * Math.sin(i * 2.1);
    group.add(tree(Math.cos(a) * far, Math.sin(a) * far, 3.4 + 1.2 * Math.sin(i * 4.7), 100 + i));
  }
  for (const [a, far, wide, high] of [[0.4, 260, 120, 22], [1.7, 300, 150, 30], [2.9, 250, 110, 19], [4.1, 310, 160, 33], [5.3, 270, 125, 24]]) {
    const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14), hill);
    mound.position.set(Math.cos(a) * far, -4, Math.sin(a) * far);
    mound.scale.set(wide, high, wide);
    group.add(mound);
  }
  return group;
}

export function build(studio) {
  const outline = new THREE.Shape(T.outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const block = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: T.height, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, T.height, 0), flat("#8b877f"));
  // The pusher is the circle the rules collide with, stood up to the height of a person.
  const hero = new THREE.Mesh(new THREE.CapsuleGeometry(HERO.r, 1.6 - 2 * HERO.r, 8, 20), flat("#2f5fd0"));
  const goal = new THREE.Mesh(new THREE.ShapeGeometry(outline).rotateX(Math.PI / 2), flat("#e6ecd6", { side: THREE.DoubleSide }));
  goal.position.set(TARGET.x, 0.03, TARGET.y);
  goal.rotation.y = -TARGET.a;
  studio.scene.add(ground(1400, "#7a8a3e", 70, 0.17), scenery(), studio.mark(goal, "blue"), studio.mark(block, "green"), studio.mark(hero, "red"));
  const eye = new THREE.Vector3(), look = new THREE.Vector3();

  return {
    reset() {},
    // row is [tick, x, y, face, gait, T x, T y, T angle, view yaw, ahead, side, run].
    pose(row) {
      const [, x, y, , , tx, ty, ta] = row;
      const there = Math.hypot(tx - TARGET.x, ty - TARGET.y) < GOAL.near && Math.abs(wrap(ta - TARGET.a)) < GOAL.turn;
      goal.material.color.set(there ? "#9df0ae" : "#e6ecd6");
      block.position.set(tx, 0, ty);
      block.rotation.y = -ta;
      hero.position.set(x, 0.8, y);
      // The view does not move. It stands high behind the field, so the T shows its shape and its way to the target.
      const fx = Math.sin(VIEW.yaw), fz = Math.cos(VIEW.yaw);
      eye.set(VIEW.at[0] - fx * VIEW.back, VIEW.high, VIEW.at[1] - fz * VIEW.back);
      look.set(VIEW.at[0], 1, VIEW.at[1]);
      studio.camera.position.copy(eye);
      studio.camera.lookAt(look);
    },
  };
}
