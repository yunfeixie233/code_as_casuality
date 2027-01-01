// Draw a scene's scripted play at the video model's frame size: the draft, and the same frames as object ids.
// Open export.html?scene=drive to look at it, add &frame=120 or &ids, and &save to download the clip as drive.tar.
// &from=150&count=124 saves a stretch of the play instead of all of it; &to=/some/path/ sends the file there with PUT.
import { Studio } from "./kit.js";

const params = new URLSearchParams(location.search), key = params.get("scene") || "drive", SIZE = [640, 384];
const rules = await import(`./${key}.rules.js`), look = await import(`./${key}.js`);
const view = document.getElementById("view"), say = document.getElementById("say");
const studio = new Studio(view, look.SETUP);
studio.size(...SIZE);
const rows = await rules.episode(), stage = look.build(studio), dt = 1 / rules.FPS;
// The video model paints 124 frames at a time and starts a new stretch every 90.
const WINDOW = 124, EVERY = 90, LOCKED = 17;
const from = +params.get("from") || 0, count = +params.get("count") || rows.length - from, name = params.get("name") || key;
let at = -1;

// Cameras that trail their subject keep a little memory, so frames are always posed in order.
function show(index, ids = false) {
  if (index < at) throw new Error("frames are posed in order: reload to go back");
  while (at < index) stage.pose(rows[++at], rows, at, dt);
  studio.ids(ids);
  studio.render();
  studio.ids(false);
}

function tar(files) {
  const text = new TextEncoder(), parts = [];
  for (const [name, data] of files) {
    const head = new Uint8Array(512), put = (value, at) => head.set(text.encode(value), at);
    put(name, 0);
    put("0000644\0", 100);
    put("0000000\0", 108);
    put("0000000\0", 116);
    put(data.length.toString(8).padStart(11, "0") + "\0", 124);
    put("00000000000\0", 136);
    put("        ", 148);
    put("0", 156);
    put("ustar\0" + "00", 257);
    put(head.reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, "0") + "\0 ", 148);
    parts.push(head, data, new Uint8Array((512 - data.length % 512) % 512));
  }
  parts.push(new Uint8Array(1024));
  return new Blob(parts, { type: "application/x-tar" });
}

async function clip(onStep = () => {}) {
  const files = [], grab = type => new Promise(done => view.toBlob(async blob => done(new Uint8Array(await blob.arrayBuffer())), type, 0.92));
  for (let i = 0; i < count; i++) {
    show(from + i);
    files.push([`draft/${String(i).padStart(4, "0")}.jpg`, await grab("image/jpeg")]);
    show(from + i, true);
    files.push([`ids/${String(i).padStart(4, "0")}.png`, await grab("image/png")]);
    onStep(i + 1);
  }
  const part = rows.slice(from, from + count);
  const note = { scene: key, title: rules.META.title, fps: rules.FPS, size: SIZE, frames: count, ids: rules.META.ids, columns: rules.COLUMNS, rows: part };
  // What happens in every stretch the model paints, in words, and the keys held at every frame, for the picture.
  if (rules.describe) {
    note.acts = [];
    // A stretch keeps its frames from behind the locked ones up to where the next stretch takes over.
    for (let start = 0; ; start += EVERY) {
      const last = start + WINDOW >= count;
      note.acts.push(rules.describe(part, start ? start + LOCKED : 0, last ? count : start + EVERY + LOCKED));
      if (last) break;
    }
  }
  if (rules.META.keys) note.keys = part.map(row => rules.META.keys(row));
  if (rules.META.pointer) note.pointer = part.map(row => rules.META.pointer(row));
  files.push(["clip.json", new TextEncoder().encode(JSON.stringify(note))]);
  return tar(files);
}

window.scenes = { key, rows, studio, show, clip };
if (params.has("save")) {
  const began = performance.now();
  window.__progress = { frames: count, done: false };
  try {
    const file = await clip(n => {
      window.__progress.pct = Math.round(n / count * 1000) / 10;
      window.__progress.s = Math.round((performance.now() - began) / 1000);
      say.textContent = `${name}: ${n} of ${count}`;
    });
    window.__progress.bytes = file.size;
    if (params.get("to")) {
      const sent = await fetch(`${params.get("to")}${name}.tar`, { method: "PUT", body: file });
      window.__progress.put = sent.status;
      say.textContent = `${name}: sent ${file.size} bytes, ${sent.status}`;
    } else {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = `${name}.tar`;
      link.click();
      say.textContent = `${name}: saved ${file.size} bytes`;
    }
    window.__progress.done = true;
  } catch (error) {
    window.__err = String(error);
    say.textContent = String(error);
  }
} else {
  show(Math.min(rows.length - 1, +params.get("frame") || 0), params.has("ids"));
  say.textContent = `${key}: ${rows.length} frames`;
}
