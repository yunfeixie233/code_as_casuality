// One local simulation serves the standalone game and the research gallery.
import './vendor/planck.min.js';
import { PushWorld, KEYS, HZ, shape, command } from './world.js';
import { loadScene } from './scene.js';
import { overlap, threshold } from './goal.js';

const defaults = { x: 620, y: 160, degrees: 36, visible: true };
const storeKey = 'code-as-causality.pusht.target.1';
const radians = (degrees) => (degrees * Math.PI) / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));

function controls(side, keys) {
  const tag = document.createElement('div');
  tag.className = 'pt-hand pt-' + side.toLowerCase();
  tag.setAttribute('role', 'group');
  tag.setAttribute('aria-label', side + ' arm');
  const label = document.createElement('div');
  label.className = 'pt-label';
  label.textContent = side + ' arm';
  tag.append(label);
  const dirs = ['up', 'left', 'down', 'right'];
  for (const [i, k] of [...keys].entries()) {
    const key = document.createElement('button');
    key.className = 'pt-key';
    key.type = 'button';
    key.dataset.key = k;
    key.textContent = k.toUpperCase();
    key.setAttribute('aria-label', side + ' arm ' + dirs[i] + ' (' + key.textContent + ')');
    key.setAttribute('aria-keyshortcuts', k);
    tag.append(key);
  }
  return tag;
}

function mount(root) {
  root.innerHTML = `
    <div class="pt-panel">
      <div class="pt-head">
        <div class="pt-title">
          <svg viewBox="0 0 32 32" aria-hidden="true"><path transform="rotate(15 16 16)" d="M3 4H29V11H19.5V29H12.5V11H3Z"/></svg>
          <span role="heading" class="pt-name">T Pushing</span>
        </div>
        <div class="pt-tools">
          <button type="button" class="pt-tool" data-edit aria-expanded="false" aria-controls="pt-settings">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3"/></svg>
            <span>Edit target</span>
          </button>
          <button type="button" class="pt-tool" data-reset aria-keyshortcuts="r" title="Reset the arms and block (R)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 10A8.6 8.6 0 1 1 5 17M3.5 4v6h6"/></svg>
            Reset
          </button>
          <button type="button" class="pt-tool" data-cancel hidden>Cancel</button>
          <button type="button" class="pt-tool pt-accent" data-done hidden>Done</button>
        </div>
      </div>
      <div class="pt-stage">
        <div class="pt-window">
          <canvas width="896" height="768" tabindex="0" aria-label="Two robot arms and a pink T on a table" aria-describedby="pt-guide"></canvas>
          <div class="pt-loading" role="status">Loading table…</div>
          <div class="pt-success" role="status" hidden>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10 4 4 8-8"/></svg>
            Target reached
          </div>
        </div>
      </div>
      <div class="pt-bottom">
        <p id="pt-guide"></p>
        <div id="pt-settings" hidden>
          <span class="pt-help">Drag the outline to move it.</span>
          <label class="pt-slider">Angle <input type="range" min="-180" max="180" step="1" aria-label="Target angle"><output></output></label>
          <label class="pt-show"><input type="checkbox"> Show target</label>
          <button class="pt-default" type="button">Use default</button>
        </div>
      </div>
    </div>`;
  const $ = (sel) => root.querySelector(sel);
  $('.pt-name').setAttribute('aria-level', root.matches('main') ? '1' : '2');
  $('.pt-stage').prepend(controls('Left', 'wasd'));
  $('.pt-stage').append(controls('Right', 'ijkl'));
  return $;
}

// The target is passive. Match the entire outline, including behind a tool.
// Keep each rotated corner on the work surface, even at a table edge.
function constrain(scene, goal) {
  goal.degrees = clamp(Math.round(goal.degrees), -180, 180);
  const a = radians(goal.degrees);
  const rows = shape(scene);
  const xs = rows.map(([x, y]) => x * Math.cos(a) - y * Math.sin(a));
  const ys = rows.map(([x, y]) => x * Math.sin(a) + y * Math.cos(a));
  const [l, t, r, b] = scene.bounds;
  goal.x = clamp(goal.x, l + 5 - Math.min(...xs), r - 5 - Math.max(...xs));
  goal.y = clamp(goal.y, t + 5 - Math.min(...ys), b - 5 - Math.max(...ys));
  return goal;
}

function savedTarget(scene) {
  try {
    const g = JSON.parse(localStorage.getItem(storeKey));
    if (g && [g.x, g.y, g.degrees].every(Number.isFinite) && typeof g.visible === 'boolean') {
      return constrain(scene, { x: g.x, y: g.y, degrees: g.degrees, visible: g.visible });
    }
  } catch {
    /* Storage may be disabled. */
  }
  return { ...defaults };
}

function drawTarget(ctx, scene, goal, editing, reached) {
  ctx.save();
  ctx.translate(goal.x, goal.y);
  ctx.rotate(radians(goal.degrees));
  ctx.beginPath();
  for (const [x, y] of shape(scene)) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.fillStyle = reached ? '#ffffff0d' : editing ? '#97d4ff66' : '#ffffff3d';
  ctx.fill();
  if (!reached) ctx.setLineDash([14, 9]);
  ctx.strokeStyle = reached ? '#146044' : editing ? '#1759ba' : '#26303ead';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = reached ? '#9affcf' : '#fff';
  ctx.stroke();
  if (editing) {
    ctx.rotate(-radians(goal.degrees));
    ctx.fillStyle = '#165ec4';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.setLineDash([]);
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.stroke(
      new Path2D('M-12 0H12M0 -12V12M-8 -4l-4 4 4 4M8 -4l4 4-4 4M-4 -8l4-4 4 4M-4 8l4 4 4-4'),
    );
  }
  ctx.restore();
}

async function play(root) {
  const $ = mount(root);
  const canvas = $('canvas'),
    ctx = canvas.getContext('2d', { alpha: false });
  const buttons = [...root.querySelectorAll('[data-key]')];
  const keys = new Set(),
    held = new Map(),
    pulses = new Map(),
    fingers = new Map();
  const angle = $('input[type=range]'),
    visible = $('input[type=checkbox]');
  const guide = $('#pt-guide'),
    success = $('.pt-success');
  const { scene, draw } = await loadScene();
  let goal = savedTarget(scene),
    edit = null,
    drag = null,
    slow = false;
  let world = new PushWorld(scene),
    settling = 0,
    lastKeys = 0,
    frame = 0;
  let last = performance.now(),
    debt = 0;
  const pressed = () => keys.size || held.size || pulses.size || fingers.size;
  const matches = (block) =>
    goal.visible &&
    overlap(scene, block, { x: goal.x, y: goal.y, a: radians(goal.degrees) }) >= threshold;
  let matched = matches(world.snapshot().block);
  function repaint() {
    const state = world.snapshot();
    draw(ctx, state);
    const g = edit || goal;
    const reached = !edit && matched;
    if (edit || g.visible) drawTarget(ctx, scene, g, !!edit, reached);
    if (success.hidden === reached) success.hidden = !reached;
    if (reached) success.classList.toggle('pt-low', goal.y < scene.size[1] / 2);
    for (const [i, b] of buttons.entries()) b.classList.toggle('is-held', !!(lastKeys & (1 << i)));
  }
  function clear() {
    keys.clear();
    held.clear();
    pulses.clear();
    fingers.clear();
    slow = false;
    lastKeys = 0;
    drag = null;
    canvas.style.cursor = '';
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    debt = 0;
    repaint();
  }
  function reset() {
    world = new PushWorld(scene);
    settling = 0;
    matched = matches(world.snapshot().block);
    clear();
  }
  const resetBtn = $('[data-reset]'),
    editBtn = $('[data-edit]');
  const done = $('[data-done]'),
    cancel = $('[data-cancel]');
  resetBtn.onclick = reset;
  function updateEdit() {
    constrain(scene, edit);
    angle.value = edit.degrees;
    $('output').value = edit.degrees + '°';
    visible.checked = edit.visible;
    repaint();
  }
  function showGuide() {
    guide.innerHTML = goal.visible
      ? '<strong>How to play</strong> Use the keys or drag either arm to push the pink T into the outline.<span class="pt-fine"> Hold <kbd>Shift</kbd> for precision.</span>'
      : '<strong>Free play</strong> Push the T with the keys or drag either arm. Choose <b>Edit target</b> to bring back the outline.';
  }
  function editing(value) {
    edit = value;
    matched = matches(world.snapshot().block);
    clear();
    root.classList.toggle('pt-editing', !!edit);
    editBtn.setAttribute('aria-expanded', String(!!edit));
    editBtn.hidden = resetBtn.hidden = guide.hidden = !!edit;
    done.hidden = cancel.hidden = $('#pt-settings').hidden = !edit;
    for (const b of buttons) b.disabled = !!edit;
    canvas.setAttribute('aria-describedby', edit ? 'pt-settings' : 'pt-guide');
    if (edit) {
      updateEdit();
      canvas.focus({ preventScroll: true });
    } else {
      showGuide();
      editBtn.focus({ preventScroll: true });
      if (world.moving || settling > 0) wake();
    }
  }
  editBtn.onclick = () => editing({ ...goal });
  cancel.onclick = () => editing(null);
  done.onclick = () => {
    goal = edit;
    try {
      localStorage.setItem(storeKey, JSON.stringify(goal));
    } catch {
      /* Current game still works. */
    }
    editing(null);
  };
  angle.oninput = () => {
    edit.degrees = Number(angle.value);
    updateEdit();
  };
  visible.onchange = () => {
    edit.visible = visible.checked;
    updateEdit();
  };
  $('.pt-default').onclick = () => {
    edit = { ...defaults };
    updateEdit();
  };

  function sample() {
    const active = new Set([...keys, ...held.values()]);
    let fine = slow;
    for (const [k, q] of pulses) {
      active.add(k);
      const tapFine = q.shift();
      fine ||= tapFine;
      if (!q.length) pulses.delete(k);
    }
    for (const { i, x, y } of fingers.values()) {
      const body = world.arms[i].getPosition();
      const dx = x - 100 * body.x,
        dy = y - 100 * body.y;
      const tolerance = fine ? 1 : 3;
      if (Math.abs(dx) > tolerance) active.add(KEYS[i * 4 + (dx > 0 ? 3 : 1)]);
      if (Math.abs(dy) > tolerance) active.add(KEYS[i * 4 + (dy > 0 ? 2 : 0)]);
    }
    return command(active, fine);
  }
  function animate(now) {
    frame = 0;
    debt += Math.min(0.1, Math.max(0, (now - last) / 1000)) * HZ;
    last = now;
    while (debt >= 1) {
      lastKeys = sample();
      if (lastKeys & 255) settling = 8;
      else if (!world.moving && settling <= 0) {
        debt = 0;
        break;
      } else settling--;
      world.tick(lastKeys);
      debt--;
      // Hold the first successful simulation tick, even between display frames.
      // Clear the old input so another deliberate movement resumes the same pose.
      const before = matched;
      matched = matches(world.snapshot().block);
      if (matched && !before) {
        clear();
        return;
      }
    }
    repaint();
    if (pressed() || world.moving || settling > 0 || lastKeys & 255)
      frame = requestAnimationFrame(animate);
  }
  function wake() {
    if (frame || edit || document.hidden || (matched && !pressed())) return;
    last = performance.now();
    debt = 0;
    frame = requestAnimationFrame(animate);
  }
  // Latch short taps for five 120 Hz steps so each advances exactly 8 free pixels.
  function tap(key) {
    const q = pulses.get(key) || [];
    for (let i = 0; i < 5; i++) q.push(slow);
    pulses.set(key, q);
    wake();
  }
  function onScreen() {
    const b = canvas.getBoundingClientRect();
    return (
      Math.min(innerHeight, b.bottom) - Math.max(0, b.top) > 0.35 * Math.min(b.height, innerHeight)
    );
  }
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || !onScreen()) return;
    if (
      e.target.closest('input,textarea,select,video,[contenteditable=true]') &&
      !root.contains(e.target)
    )
      return;
    if (edit) {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancel.click();
        return;
      }
      if (e.key === 'Enter' && !e.target.closest('button')) {
        e.preventDefault();
        done.click();
        return;
      }
      const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
        e.key
      ];
      if (delta && e.target !== angle && root.contains(e.target)) {
        e.preventDefault();
        edit.x += delta[0] * (e.shiftKey ? 1 : 5);
        edit.y += delta[1] * (e.shiftKey ? 1 : 5);
        updateEdit();
      }
      return;
    }
    if (e.key === 'Shift') {
      slow = true;
      return;
    }
    if (e.code === 'KeyR' && !e.repeat) {
      reset();
      return;
    }
    if (!/^Key[WASDIJKL]$/.test(e.code)) return;
    e.preventDefault();
    if (!e.repeat) {
      const k = e.code.slice(-1).toLowerCase();
      slow = e.shiftKey;
      keys.add(k);
      tap(k);
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') slow = false;
    if (e.code.startsWith('Key')) keys.delete(e.code.slice(-1).toLowerCase());
  });
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clear();
    else if (world.moving || settling > 0) wake();
  });
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) clear();
    else if (world.moving || settling > 0) wake();
  }).observe(canvas);

  for (const b of buttons) {
    b.onpointerdown = (e) => {
      if (e.button !== 0) return;
      b.setPointerCapture(e.pointerId);
      held.set(e.pointerId, b.dataset.key);
      tap(b.dataset.key);
    };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = (e) => held.delete(e.pointerId);
    b.onclick = (e) => {
      if (e.detail === 0) tap(b.dataset.key);
    };
    b.oncontextmenu = (e) => e.preventDefault();
  }
  function locate(e) {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * canvas.width) / rect.width;
    const y = ((e.clientY - rect.top) * canvas.height) / rect.height;
    const distances = world.snapshot().arms.map((p, i) => {
      const ahead = scene.arms[i].sign * (p.x - x);
      return Math.hypot(Math.max(0, -ahead, ahead - 150), p.y - y);
    });
    const i = distances.indexOf(Math.min(...distances));
    return { x, y, i, near: distances[i] < 64 };
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    const { x, y, i, near } = locate(e);
    if (edit) {
      if (drag) return;
      canvas.setPointerCapture(e.pointerId);
      const a = radians(edit.degrees);
      const dx = x - edit.x,
        dy = y - edit.y;
      const u = Math.cos(a) * dx + Math.sin(a) * dy,
        v = -Math.sin(a) * dx + Math.cos(a) * dy;
      const { cap, width, stem, height } = scene.block;
      const inside =
        (Math.abs(u) <= width / 2 + 16 && Math.abs(v) <= cap / 2 + 16) ||
        (Math.abs(u) <= stem / 2 + 16 && v >= 0 && v <= height - cap / 2 + 16);
      drag = { id: e.pointerId, dx: inside ? dx : 0, dy: inside ? dy : 0 };
      edit.x = x - drag.dx;
      edit.y = y - drag.dy;
      updateEdit();
      canvas.style.cursor = 'grabbing';
    } else if (near && ![...fingers.values()].some((p) => p.i === i)) {
      canvas.setPointerCapture(e.pointerId);
      const p = world.snapshot().arms[i];
      fingers.set(e.pointerId, { i, x: p.x, y: p.y, dx: x - p.x, dy: y - p.y });
      canvas.style.cursor = 'grabbing';
      wake();
    }
  };
  canvas.onpointermove = (e) => {
    const p = locate(e),
      finger = fingers.get(e.pointerId);
    if (edit && drag?.id === e.pointerId) {
      edit.x = p.x - drag.dx;
      edit.y = p.y - drag.dy;
      updateEdit();
    } else if (finger) {
      finger.x = p.x - finger.dx;
      finger.y = p.y - finger.dy;
    } else if (!drag && !fingers.size) canvas.style.cursor = edit ? 'move' : p.near ? 'grab' : '';
  };
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => {
        if (drag?.id === e.pointerId) drag = null;
        fingers.delete(e.pointerId);
        canvas.style.cursor = '';
      };
  canvas.oncontextmenu = (e) => e.preventDefault();
  showGuide();
  repaint();
  $('.pt-loading').hidden = true;
  root.dataset.ready = 'true';
}

const root = document.querySelector('[data-pusht]');
if (root && !new URLSearchParams(location.search).has('teasers')) {
  play(root).catch((error) => {
    console.error(error);
    const message = root.querySelector('.pt-loading') || root;
    message.textContent = 'The table could not load. ';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Try again';
    retry.onclick = () => location.reload();
    message.append(retry);
  });
} else if (root) root.hidden = true;
