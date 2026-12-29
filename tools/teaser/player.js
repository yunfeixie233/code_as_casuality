// Web adapter for teaser.render.export_mp4. Each requested sample is decoded before capture.
const byId = id => document.getElementById(id);
let spec, streams, acts, duration;
function writeCode(lines) {
  const pre = byId("program");
  const n = Math.max(...lines.map(l => l.code.length));
  pre.style.fontSize = Math.min(37, 1410 / n) + "px";
  for (const {code} of lines) {
    const row = document.createElement("div");
    for (const token of code.split(/(\b(?:for|in|return|if|else|while|break|continue|def|is|None|and|not|or)\b|\b\d+(?:\.\d*)?\b)/g)) {
      const part = document.createElement(/^\d/.test(token) ? "em" : /^[a-zA-Z]+$/.test(token) ? "b" : "span");
      part.textContent = token;
      row.append(part);
    }
    pre.append(row);
  }
}
async function loadCase(config, manifest) {
  spec = config;
  streams = manifest.streams;
  duration = 0;
  acts = {};
  // Some versions of the exporter fold the one-second wipe into the draft.
  const timing = spec.timings_s;
  const wipe = timing.act4_diffusion ?? 1;
  const draft = timing.act3_draft - (timing.act4_diffusion ? 0 : wipe);
  const timeline = {...timing, act3_draft:draft, act4_diffusion:wipe};
  for (const key of Object.keys(timeline).sort()) {
    const interval = timeline[key];
    acts[key] = {start:duration, mid:duration + interval/2, end:duration + interval};
    duration += interval;
  }
  document.body.classList.toggle("square", manifest.width === manifest.height);
  byId("task").textContent = spec.title;
  writeCode(spec.code_panel.lines);
  await document.fonts.ready;
  await renderAt(0);
  return {duration};
}
async function draw(id, key, fraction) {
  const img = byId(id);
  const frames = streams[key];
  const url = frames[Math.round(Math.min(1, Math.max(0, fraction)) * (frames.length - 1))];
  if (!url) throw Error("Missing " + key);
  if (img.src !== url) img.src = url;
  await img.decode();
}
async function renderAt(t) {
  const names = Object.keys(acts);
  const i = names.findIndex(k => t < acts[k].end);
  const act = acts[names[i]];
  const u = (t - act.start) / (act.end - act.start);
  const hold = spec.failure.pause_frame / (streams.final.length - 1);
  const v2v = spec.mode === "v2v";
  const source = i === 2 && v2v;
  const code = (i === 2 && !v2v) || i === 3;
  const wipe = i === 4;
  byId("program").hidden = !code;
  byId("before").hidden = code;
  byId("wipe").hidden = !wipe;
  byId("left").textContent = source ? "Source video" : code ? "Python program" : "MiniMax-H3";
  byId("right").textContent = source || code ? "Code draft" : "MiniMax-H3 + Video CaP";
  byId("task").textContent = code ? spec.diffusion.value_callout : spec.title;
  const f = i === 0 ? u : i === 1 || wipe ? hold :
    i === 5 ? Math.min(1, u / .87) : source || v2v ? u :
    (t - acts.act2_code.start) / (acts.act3_draft.end - acts.act2_code.start);
  const jobs = [draw("after", source || code ? "draft" : "final", f)];
  if (!code) jobs.push(draw("before", source ? "source" : "h3_baseline", f));
  if (wipe) {
    byId("wipe").style.clipPath = 'inset(0 0 0 ' + (100 * u * u * (3 - 2*u)) + '%)';
    jobs.push(draw("wipe", "draft", hold));
  }
  await Promise.all(jobs);
  for (const el of document.querySelectorAll('header,pre:not([hidden])')) {
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.parentElement.clientHeight)
      throw Error('Clipped teaser content: ' + el.id);
  }
}
window.__TEASER__ = {loadCase, renderAt, getActMidpoints: () => acts};
