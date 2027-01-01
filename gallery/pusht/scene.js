import { shape, jaw } from './world.js';

const COLORS = ['#ffa935', '#4ddcc5', '#ff6f9f'];
const IDS = ['#ff0000', '#00ff00', '#0000ff'];
const image = async (name) => {
  const im = new Image();
  im.src = window.PUSHT_PACK?.images[name] || new URL('scene/' + name + '.png', import.meta.url);
  await im.decode();
  return im;
};
function tinted(im, color) {
  const tmp = document.createElement('canvas');
  tmp.width = im.width;
  tmp.height = im.height;
  const ctx = tmp.getContext('2d');
  ctx.drawImage(im, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, im.width, im.height);
  return tmp;
}
function shadow(im, blur, opacity) {
  const tmp = document.createElement('canvas');
  tmp.width = im.width + 80;
  tmp.height = im.height + 80;
  const ctx = tmp.getContext('2d');
  ctx.filter = 'blur(' + blur + 'px)';
  ctx.globalAlpha = opacity;
  ctx.drawImage(tinted(im, '#281710'), 40, 40);
  return tmp;
}
function local(ctx, pose, draw) {
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.a);
  draw();
  ctx.restore();
}
function border(ctx, coords, color) {
  ctx.beginPath();
  coords.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
}
function cylinder(c, x, length, r, stops) {
  const shade = c.createLinearGradient(0, -r, 0, r);
  stops.forEach((color, i) => shade.addColorStop(i / (stops.length - 1), color));
  c.fillStyle = shade;
  c.fillRect(x, -r, length, 2 * r);
}
function cable(c, base, dy, width, color) {
  c.beginPath();
  c.moveTo(base, dy);
  c.bezierCurveTo(base + 19, dy + 36, -235, 129, -193, 76);
  c.lineCap = 'round';
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function linkage(ctx, pose, a, idColor) {
  const width = 896,
    side = a.sign,
    fromRail = side === 1 ? pose.x : width - pose.x;
  const base = -Math.max(258, fromRail + 5);
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.scale(side, side);
  // The linear stage is outside the table. The inner sleeve extends at half
  // speed, so the cable slack and exposed piston length vary with reach.
  const elbow = (base - 202) * 0.5;
  const sag = 42 - Math.min(45, Math.max(0, fromRail - 315) * 0.13);
  if (idColor) {
    ctx.fillStyle = idColor;
    ctx.fillRect(base, -30, elbow - base + 4, 60);
    ctx.fillRect(elbow, -21, -192 - elbow, 42);
    ctx.fillRect(-250, -30, 47, 60);
    cable(ctx, base, sag, 7, idColor);
  } else {
    ctx.save();
    ctx.shadowBlur = 17;
    ctx.shadowOffsetY = 12;
    ctx.shadowColor = '#291c1585';
    ctx.fillStyle = '#171917';
    ctx.fillRect(base, -21, -196 - base, 42);
    ctx.restore();
    cylinder(ctx, base, -194 - base, 20, [
      '#23231f',
      '#4d4a41',
      '#595954',
      '#343532',
      '#1d211d',
      '#171715',
    ]);
    cylinder(ctx, base, elbow - base + 7, 29, [
      '#121410',
      '#21241e',
      '#2d2e28',
      '#1b1d18',
      '#10120f',
      '#090b08',
    ]);
    cylinder(ctx, elbow - 6, 13, 31, ['#171814', '#524e42', '#353830', '#131410']);
    cylinder(ctx, -252, 51, 26, ['#11110e', '#2e2f2a', '#131612', '#0e0d0c']);
    for (const [x, w, r] of [
      [-249, 6, 28],
      [-237, 19, 25],
      [-219, 12, 30],
      [-208, 6, 27],
    ]) {
      cylinder(ctx, x, w, r, ['#141816', '#313329', '#111512', '#0c100c']);
    }
    for (const y of [-19, 19]) {
      ctx.beginPath();
      ctx.arc(-245, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#65675d';
      ctx.fill();
    }
    cable(ctx, base, sag, 8, '#282620');
    cable(ctx, base, sag, 5, '#484641');
    cable(ctx, base, sag, 1, '#615e59');
  }
  ctx.restore();
}
export async function loadScene() {
  const scene =
    window.PUSHT_PACK?.scene ||
    (await (await fetch(new URL('scene/scene.json', import.meta.url))).json());
  const [plate, ...sprites] = await Promise.all(['plate', 'left', 'right', 'block'].map(image));
  const parts = sprites.map((im, i) => ({
    im,
    shade: shadow(im, i === 2 ? 10 : 13, i === 2 ? 0.24 : 0.36),
    contact: shadow(im, i === 2 ? 2 : 4, i === 2 ? 0.33 : 0.18),
  }));
  const params = [...scene.arms, scene.block];
  function draw(ctx, state, mode = 'scene') {
    const [w, h] = scene.size;
    ctx.save();
    ctx.setTransform(ctx.canvas.width / w, 0, 0, ctx.canvas.height / h, 0, 0);
    const ids = mode === 'ids';
    if (ids) {
      ctx.fillStyle = 'black';
      ctx.fillRect(0, 0, w, h);
    } else ctx.drawImage(plate, 0, 0);
    const poses = [...state.arms, state.block];
    for (const i of [2, 0, 1]) {
      const p = poses[i],
        a = params[i],
        s = parts[i];
      if (i !== 2) linkage(ctx, p, a, ids ? IDS[i] : null);
      if (!ids) {
        ctx.save();
        ctx.translate((p.x - w * 0.5) * 0.045, i === 2 ? 6 : 14);
        local(ctx, p, () => ctx.drawImage(s.shade, a.dx - 40, a.dy - 40));
        ctx.restore();
        ctx.save();
        ctx.translate(1, i === 2 ? 2 : 5);
        local(ctx, p, () => ctx.drawImage(s.contact, a.dx - 40, a.dy - 40));
        ctx.restore();
      }
      local(ctx, p, () => {
        ctx.drawImage(ids ? (s.id ??= tinted(s.im, IDS[i])) : s.im, a.dx, a.dy);
        if (mode === 'masks') {
          ctx.globalAlpha = 0.62;
          ctx.drawImage((s.tint ??= tinted(s.im, COLORS[i])), a.dx, a.dy);
          ctx.globalAlpha = 1;
          border(ctx, i === 2 ? shape(scene) : jaw(a), COLORS[i]);
        }
      });
    }
    if (mode === 'contacts') {
      const [l, t, r, b] = scene.bounds;
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#a3ffd1';
      ctx.strokeRect(l, t, r - l, b - t);
      local(ctx, state.block, () => border(ctx, shape(scene), COLORS[2]));
      state.arms.forEach((p, i) =>
        local(ctx, p, () => {
          const a = scene.arms[i];
          border(ctx, jaw(a), COLORS[i]);
          ctx.strokeRect(-a.sign * a.jaw, -49, -a.sign * (149 - a.jaw), 98);
        }),
      );
      for (const { x, y, nx, ny } of state.hits) {
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fillStyle = 'white';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#21342c';
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + nx * 34, y + ny * 34);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  return { scene, draw };
}
