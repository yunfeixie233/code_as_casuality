/* Deterministic Code-as-Pixels Video Correction Diffusion Player (3-Stage Roadmap Layout) */
(() => {
  const $ = (id) => document.getElementById(id);
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const ease = (t) => {
    const c = clamp01(t);
    return c * c * (3 - 2 * c);
  };

  const ACT_KEYS = [
    "act0_source",
    "act1_h3_fail",
    "act2_code",
    "act3_draft",
    "act4_diffusion",
    "act5_final_replay",
  ];

  const state = {
    spec: null,
    manifest: null,
    frames: { source: [], h3: [], draft: [], final: [] },
    vidW: 640,
    vidH: 384,
    numFrames: 96,
    duration: 21.4,
    playing: false,
    playT0: 0,
    playBase: 0,
    raf: 0,
  };

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  /* Render instruction with explicit bolded keywords so edits are clear at a glance */
  function formatInstructionHtml(text, boldPhrases) {
    let html = escapeHtml(text || "");
    const phrases = (boldPhrases || [])
      .filter((p) => p && p.trim().length >= 3)
      .slice()
      .sort((a, b) => b.length - a.length);
    for (const raw of phrases) {
      const esc = escapeHtml(raw.trim()).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      try {
        html = html.replace(new RegExp(`(${esc})`, "i"), "<strong>$1</strong>");
      } catch (_) {}
    }
    return html;
  }

  function highlightPy(code) {
    let h = escapeHtml(code);
    h = h.replace(
      /\b(for|in|if|else|elif|def|return|import|from|and|or|not|True|False|None|range)\b/g,
      '<span class="kw">$1</span>'
    );
    h = h.replace(/\b([a-zA-Z_][a-zA-Z0-9_]*)(?=\()/g, '<span class="fn">$1</span>');
    h = h.replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="num">$1</span>');
    return h;
  }

  function sigmaAtProgress(p, sigmaStart, shift = 12.0) {
    const bTop = sigmaStart / (shift - (shift - 1.0) * sigmaStart);
    const b = bTop * (1.0 - clamp01(p));
    if (b <= 1e-6) return 0.0;
    return (shift * b) / (1.0 + (shift - 1.0) * b);
  }

  function buildNoisePattern(seed, w = 160, h = 96) {
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d");
    const img = ctx.createImageData(w, h);
    let a = (Number(seed) || 7591) + 0x9e3779b9;
    const rnd = () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < img.data.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        img.data[i + c] = Math.max(0, Math.min(255, Math.round(128 + (rnd() + rnd() + rnd() - 1.5) * 165)));
      }
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  function paintMaskedVeil(amount, frameIdx) {
    const el = $("stageVeil");
    if (amount <= 0.008 || !state.veilNoise) {
      $("tzFig").style.setProperty("--veil", "0");
      return;
    }
    const vw = state.veilNoise.width;
    const vh = state.veilNoise.height;
    if (el.width !== vw || el.height !== vh) {
      el.width = vw;
      el.height = vh;
    }
    const ctx = el.getContext("2d");
    ctx.clearRect(0, 0, vw, vh);
    const offX = (frameIdx * 17) % vw;
    const offY = (frameIdx * 11) % vh;
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(state.veilNoise, -offX, -offY);
    ctx.drawImage(state.veilNoise, vw - offX, -offY);
    ctx.drawImage(state.veilNoise, -offX, vh - offY);
    ctx.drawImage(state.veilNoise, vw - offX, vh - offY);

    const alphaSrc = state.noiseMap;
    if (alphaSrc) {
      const mCv = document.createElement("canvas");
      mCv.width = vw;
      mCv.height = vh;
      const mCtx = mCv.getContext("2d");
      mCtx.drawImage(alphaSrc, 0, 0, vw, vh);
      const d = mCtx.getImageData(0, 0, vw, vh).data;
      const vData = ctx.getImageData(0, 0, vw, vh);
      const v = vData.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = d[i];
        v[i + 3] = lum > 12 ? Math.min(255, Math.round(lum * 1.15)) : 0;
      }
      ctx.putImageData(vData, 0, 0);
    }
    $("tzFig").style.setProperty("--veil", clamp01(amount).toFixed(3));
  }

  function fitBox(cardId, fitId, canvasIds) {
    const card = $(cardId);
    const fit = $(fitId);
    if (!card || !fit) return;
    const sw = card.clientWidth || 720;
    const sh = card.clientHeight || 540;
    const aspect = state.vidW / Math.max(1, state.vidH);
    let fw = sw;
    let fh = sw / aspect;
    if (fh > sh) {
      fh = sh;
      fw = sh * aspect;
    }
    fit.style.width = `${Math.round(fw)}px`;
    fit.style.height = `${Math.round(fh)}px`;
    for (const id of canvasIds) {
      const cv = $(id);
      if (cv && (cv.width !== state.vidW || cv.height !== state.vidH)) {
        cv.width = state.vidW;
        cv.height = state.vidH;
      }
    }
  }

  function getFrame(stream, idx) {
    const arr = state.frames[stream];
    if (!arr || !arr.length) return null;
    return arr[Math.max(0, Math.min(arr.length - 1, Math.round(idx)))];
  }

  function drawTo(canvasId, img) {
    if (!img) return;
    const cv = $(canvasId);
    if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
  }

  function numberLabel(i) {
    return state.defects.length > 1 ? `<span class="marker-num">${i + 1}</span>` : "";
  }

  function placeMarkers(id) {
    const box = $(id);
    const w = box.clientWidth, h = box.clientHeight;
    const corrected = id === "baselineMarkers" || id === "greenReplay";
    box.innerHTML = state.defects.map((d, i) => {
      const roi = corrected ? d.correct_roi || d.roi : d.roi;
      const top = state.defects.length > 1 ? 26 : 8;
      const r = Math.min(roi.radius_norm * w, (h - top - 8) / 2);
      const x = Math.min(w - r - 8, Math.max(r + 8, w * roi.cx));
      const y = Math.min(h - r - 8, Math.max(r + top, h * roi.cy));
      return `<div class="mark" style="left:${x}px;top:${y}px;width:${2*r}px">${numberLabel(i)}</div>`;
    }).join("");
  }

  function populateFromSpec(spec) {
    $("caseTitle").textContent = spec.title;
    const instruction = formatInstructionHtml(spec.objective_bold, spec.bold_phrases);
    state.generation = spec.mode !== "v2v";
    state.paired = spec.mode !== "t2v";
    state.condition = state.generation && !$("condition").hidden ? $("conditionImage") : null;
    if (state.paired && !state.condition && !state.frames.source.length) {
      throw new Error("A source video or condition image is required for " + spec.case_id);
    }
    $("appRoot").classList.toggle("paired", state.paired);
    $("stepPanel").hidden = $("noiseLabel").hidden = true;
    $("stageMain").hidden = $("stageVeil").hidden = false;
    $("baseLabel").textContent = !state.paired ? "MiniMax-H3" : state.condition ? "Condition image" : "Input video";
    const output = $("finalReplay").parentElement;
    const failed = state.paired ? $("finalColumn") : $("baseColumn");
    failed.querySelector(".replay-fit").append($("redReplay"));
    failed.append($("redReasons"));
    (state.paired ? output : $("stageFit")).append($("stageMain"), $("stageVeil"));
    const task = state.generation ? "Video generation" : "Video editing";
    $("taskType").textContent = `${task} (${spec.mode.toUpperCase()})`;
    $("taskType").classList.toggle("generation", state.generation);
    $("s1Eyebrow").textContent = state.generation ? "Generation prompt" : "Editing instruction";
    const words = instruction.replace(/<[^>]+>|[^<\s]+/g, token =>
      token.startsWith("<") ? token : `<span class="word">${token}</span>`);
    $("s1InstrText").innerHTML = words;
    $("pinnedInstruction").dataset.label = $("s1Eyebrow").textContent;
    $("pinnedInstruction").innerHTML = `<span>${words}</span>`;
    $("pinnedInstruction").hidden = false;
    const pLen = spec.objective_bold.length;
    $("s1InstrText").style.fontSize = pLen > 210 ? "22px" : pLen > 155 ? "25px" : "28px";
    if (!state.generation) $("s1InstrText").style.fontSize = pLen > 130 ? "34px" : "40px";
    $("finalLabel").textContent = "Code as Causality";
    $("tzFig").style.setProperty("--video-aspect", state.vidW / state.vidH);

    const defects = spec.failure.defects?.length ? spec.failure.defects : [spec.failure];
    state.defects = defects;
    $("s1View").classList.toggle("generation", state.generation);

    $("s1View").classList.toggle("portrait", state.vidW < state.vidH);
    $("s1View").classList.toggle("square", state.vidW === state.vidH);
    $("leftLabel").textContent = state.generation ? "MiniMax-H3" : "Input video";
    $("rightLabel").textContent = state.generation ? $("finalLabel").textContent : "MiniMax-H3";
    const reasons = field => defects.map((d, i) =>
      `<div class="reason">${numberLabel(i)}<span>${escapeHtml(d[field])}</span></div>`
    ).join("");
    $("leftReasons").innerHTML = reasons("caption");
    $("reasons").innerHTML = reasons("correction");
    $("redReasons").innerHTML = reasons("caption");
    $("greenReasons").innerHTML = reasons("correction");
    $("leftMarkers").hidden = false;
    $("s1SourceCard").classList.remove("on-red");

    // Keep the excerpts in execution order and omit diffusion bookkeeping.
    const lines = spec.code_panel.lines.filter(l =>
      !/\b(?:write_mask|write|noise_strength|denoise_mask|sigma)\b/i.test(l.code) &&
      !/diffusion|quantitative calculation/i.test(l.note)
    ).slice(0, 3);
    state.lines = lines;
    $("codeRows").innerHTML = lines.map((l, i) => `
      ${i ? '<div class="code-gap" aria-hidden="true">…</div>' : ""}
      <div class="code-row">
        ${l.note ? `<div class="code-note">${escapeHtml(l.note)}</div>` : ""}
        <div class="code-text"></div>
      </div>`).join("");

    const t = spec.timings_s;
    state.duration = ACT_KEYS.reduce((acc, k) => acc + Number(t[k] || 2.5), 0);
  }

  async function loadImage(url) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error(`Failed to load ${url}`));
      im.src = url;
    });
  }

  async function loadStream(urls) {
    if (!urls || !urls.length) return [];
    const out = new Array(urls.length);
    const batch = 16;
    for (let i = 0; i < urls.length; i += batch) {
      const imgs = await Promise.all(urls.slice(i, i + batch).map(loadImage));
      for (let j = 0; j < imgs.length; j++) out[i + j] = imgs[j];
    }
    return out;
  }

  async function loadCase(spec, frameManifest) {
    state.spec = spec;
    state.manifest = frameManifest;
    state.vidW = frameManifest.width || 640;
    state.vidH = frameManifest.height || 384;
    state.numFrames = frameManifest.num_frames || 96;

    const [source, h3, draft, final] = await Promise.all([
      loadStream(frameManifest.streams.source),
      loadStream(frameManifest.streams.h3_baseline),
      loadStream(frameManifest.streams.draft),
      loadStream(frameManifest.streams.final),
    ]);
    state.frames = { source, h3, draft, final };
    const map = frameManifest.streams.noise_strength?.at(-1) || frameManifest.streams.write_mask?.at(-1);
    state.noiseMap = map ? await loadImage(map) : null;
    state.veilNoise = buildNoisePattern(7591, 160, Math.max(72, Math.round(160 * state.vidH / state.vidW)));
    for (const id of ["baselineReplay", "finalReplay"]) {
      $(id).width = state.vidW;
      $(id).height = state.vidH;
    }
    $("replay").hidden = true;
    const condition = frameManifest.streams.condition_image?.[0];
    $("condition").hidden = !condition;
    $("s1ArrowBox").hidden = !!condition || spec.mode === "v2v";
    if (condition) {
      $("conditionImage").src = condition;
      await $("conditionImage").decode();
    }
    populateFromSpec(spec);

    await document.fonts.ready;
    // Measure both Stage 1 and Stage 2/3 viewports cleanly before starting
    $("s1View").hidden = false;
    $("s23View").hidden = true;
    const objective = $("s1InstrText");
    while (objective.closest(".s1-mid").offsetHeight > $("s1View").clientHeight - 120
           && parseFloat(objective.style.fontSize) > 18) {
      objective.style.fontSize = (parseFloat(objective.style.fontSize) - 1) + "px";
    }
    measureInstruction();
    fitBox("s1SourceCard", "s1SrcFit", ["s1SrcCanvas"]);
    fitBox("s1H3Card", "s1H3Fit", ["s1H3Canvas"]);

    placeMarkers("baselineMarkers");
    placeMarkers("leftMarkers");
    $("s1View").hidden = true;
    $("s23View").hidden = false;
    $("tzModel").textContent = "MiniMax-H3";
    fitBox("tzStage", "stageFit", ["stageMain"]);
    placeMarkers("codeMarkers");
    $("s23View").hidden = true;
    $("replay").hidden = false;
    placeMarkers("redReplay");
    placeMarkers("greenReplay");

    renderAt(0);
    return {
      duration: state.duration,
      numFrames: state.numFrames,
      width: state.vidW,
      height: state.vidH,
    };
  }

  // Measure both endpoints once, after the font loads. Interpolation uses the
  // export clock so seeking forwards or backwards produces the same frame.
  function measureInstruction() {
    const source = $("s1InstrText"), pinned = $("pinnedInstruction");
    const line = pinned.firstElementChild;
    let size = 38;
    pinned.style.fontSize = size + "px";
    while (size > 18 && (line.offsetHeight > 82 ||
           (size > 31 && line.offsetHeight > size * 1.2) ||
           pinned.scrollWidth > pinned.clientWidth)) {
      pinned.style.fontSize = --size + "px";
    }
    const targets = pinned.querySelectorAll(".word");
    state.prompt = {
      card: source.closest(".s1-mid"),
      scale: size / parseFloat(source.style.fontSize),
      start: source.closest(".s1-mid").getBoundingClientRect(),
      text: source.getBoundingClientRect(),
      end: pinned.getBoundingClientRect(),
      words: Array.from(source.querySelectorAll(".word"), (word, i) => ({
        word, from: word.getBoundingClientRect(), to: targets[i].getBoundingClientRect()
      }))
    };
  }

  function positionInstruction(act, f) {
    if (state.paired) {
      $("openingHeading").style.opacity = 1;
      $("roadmap").style.opacity = 1;
      $("promptBackdrop").hidden = true;
      $("pinnedInstruction").hidden = false;
      return;
    }
    const move = 1;
    const remaining = (1 - f) * state.spec.timings_s[ACT_KEYS[move]];
    const p = act < move ? 0 : act === move ? clamp01(1 - remaining / .875) : 1;
    const pin = $("pinnedInstruction"), bg = $("promptBackdrop");
    const {card, start, end, scale, words} = state.prompt;
    const fade = 1 - ease(p / .25);
    $("openingHeading").style.opacity = fade;
    pin.hidden = p < 1;
    bg.hidden = p === 0 || p === 1;
    // Leave a clear path between the two layouts. The text stays fully opaque.
    $("roadmap").style.opacity = 1 - ease((p - .26) / .22) + ease((p - .94) / .06);
    for (const el of $("s1View").querySelectorAll(".s1-col, .prompt-eyebrow, .s1-arrow-box, #condition")) {
      el.style.opacity = fade;
    }
    card.style.background = p === 0 ? "" : "transparent";
    if (p === 1) return;
    // Spread each line across the header before bringing the lines together.
    const x = ease((p - .17) / .49), y = ease(p);
    const z = 1 + (scale - 1) * x;
    const collapse = ease((p - .61) / .28);
    const center = state.prompt.text.top + state.prompt.text.height / 2;
    const dest = end.top + end.height / 2;
    let top = center + (dest - center) * y, bottom = top;
    for (const {word, from, to} of words) {
      const dx = (to.left - from.left) * x;
      const row = (from.top + from.height / 2 - center) * z;
      const dy = center + (dest - center) * y + row * (1 - collapse)
                 + (to.top + to.height / 2 - dest) * collapse - from.height * z / 2 - from.top;
      word.style.transform = p ? `translate(${dx}px,${dy}px) scale(${z})` : "";
      top = Math.min(top, from.top + dy);
      bottom = Math.max(bottom, from.top + dy + from.height * z);
    }
    if (!p) return;
    const width = start.width + (end.width - start.width) * x;
    const pad = (end.height - words[0].to.height) / 2;
    const upper = Math.min(top - 18, top - pad, start.top + (end.top - start.top) * y);
    const lower = Math.max(bottom + 18, bottom + pad, start.bottom + (end.bottom - start.bottom) * y);
    Object.assign(bg.style, {left: (1920 - width) / 2 + "px", width: width + "px",
                             top: upper + "px", height: lower - upper + "px"});
  }

  function actAt(timeSec) {
    const t = state.spec.timings_s;
    let rem = Math.max(0, Math.min(state.duration - 1e-5, timeSec));
    for (let i = 0; i < ACT_KEYS.length; i++) {
      const dur = Number(t[ACT_KEYS[i]]);
      if (rem < dur - 1e-8 || i === ACT_KEYS.length - 1) {
        return { act: i, f: clamp01(rem / Math.max(0.001, dur)), localSec: rem };
      }
      rem -= dur;
    }
    return { act: ACT_KEYS.length - 1, f: 1, localSec: 0 };
  }

  /* Update the prominent full-width 3-stage connected roadmap header */
  function updateRoadmap(act, f) {
    const advancing = act === 1 && (1 - f) * state.spec.timings_s.act1_h3_fail < .25;
    const stageIdx = act <= 1 && !advancing ? 1 : act <= 3 ? 2 : 3;
    for (const s of [1, 2, 3]) {
      const el = $(`rmStage${s}`);
      el.classList.toggle("active", s === stageIdx);
      el.classList.toggle("done", s < stageIdx);
    }
    // Connected roadmap arrows between Stage 1 -> Stage 2 -> Stage 3
    const p12 = act < 2 ? (act === 1 && f > 0.78 ? ease((f - 0.78) / 0.22) : 0) : 1;
    const p23 = act < 4 ? (act === 3 && f > 0.78 ? ease((f - 0.78) / 0.22) : 0) : 1;
    $("rmLine12").style.strokeDasharray = `${(52 * p12).toFixed(1)} 80`;
    $("rmHead12").classList.toggle("lit", p12 > 0.85);
    $("rmLine23").style.strokeDasharray = `${(52 * p23).toFixed(1)} 80`;
    $("rmHead23").classList.toggle("lit", p23 > 0.85);
  }

  // Source-based comparisons share one fixed pair of viewports for every act.
  function renderComparison(act, f, tFail) {
    const replay = act === ACT_KEYS.length - 1;
    const intro = act < 2;
    const processing = !intro && !replay;
    const duration = state.spec.timings_s[ACT_KEYS[act]];
    const play = Math.max(.1, Math.min(duration - 2, (tFail + 1) / 24));
    const index = replay ? Math.floor(f * state.numFrames + 1e-7) :
      intro ? Math.round(tFail * clamp01(f * duration / play)) : tFail;
    const baseline = act === 0 || (act === 2 && f < .33);
    const focus = ease((1 - Math.abs(index - tFail) / 15) * 2.3);
    const ring = intro ? ease((f * duration - play) / .36) : 0;
    $("stageMain").hidden = $("stageVeil").hidden = state.paired && !processing;
    $("finalReplay").hidden = processing;
    $("finalColumn").classList.toggle("baseline", baseline);
    $("finalLabel").textContent = baseline ? "MiniMax-H3" : "Code as Causality";
    $("stepPanel").hidden = !(state.paired && (act === 2 || act === 3));
    $("noiseLabel").hidden = !(state.paired && act === 4);
    if (state.paired) {
      drawTo("baselineReplay", state.condition || getFrame("source", index));
    } else {
      drawTo("baselineReplay", getFrame("h3", index));
    }
    if (!processing) drawTo("finalReplay", getFrame(baseline ? "h3" : "final", index));
    for (const color of ["red", "green"]) {
      const shown = color === "red" ? (baseline || !state.paired) : !baseline;
      const marks = $(color + "Replay");
      marks.style.opacity = shown ? (replay ? focus : Math.min(1, ring * 4)) : 0;
      marks.style.setProperty("--sweep", (replay ? 100 : ring * 100) + "%");
      $(color + "Reasons").style.opacity = shown ? ring : 0;
    }
    if (!$("stepPanel").hidden) {
      const lines = state.lines;
      const position = act === 2 ? f * lines.length : lines.length;
      const i = Math.min(lines.length - 1, Math.floor(position));
      const line = lines[i];
      if (!line) throw new Error("Missing Python explanation");
      $("stepNote").textContent = line.note;
      const take = Math.ceil(clamp01((position - i) * 1.65) * line.code.length);
      $("stepCode").innerHTML = (i ? "…  " : "") + highlightPy(line.code.slice(0, take));
    }
    if (!$("noiseLabel").hidden) {
      $("noiseLabel").textContent = f < .28 ? "Diffusion · Adding noise" : "Diffusion · Denoising";
    }
  }

  // Reveal the recorded draft over the paused frame with a soft moving edge.
  function revealDraft(frame, amount) {
    drawTo("stageMain", getFrame("h3", frame));
    const draft = getFrame("draft", frame);
    if (!draft || !amount) return;
    const cv = $("stageMain"), ctx = cv.getContext("2d");
    const layer = state.layer ||= document.createElement("canvas");
    layer.width = cv.width;
    layer.height = cv.height;
    const paint = layer.getContext("2d");
    paint.drawImage(draft, 0, 0, cv.width, cv.height);
    const edge = cv.height * (1.14 - 1.28 * amount);
    const gradient = paint.createLinearGradient(0, edge - cv.height * .14, 0, edge + cv.height * .14);
    gradient.addColorStop(0, "transparent");
    gradient.addColorStop(1, "black");
    paint.globalCompositeOperation = "destination-in";
    paint.fillStyle = gradient;
    paint.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(layer, 0, 0);
  }

  function renderAt(timeSec) {
    if (!state.spec) return;
    const spec = state.spec;
    const fig = $("tzFig");
    const setVar = (k, v) => fig.style.setProperty(k, String(v));

    const { act, f } = actAt(timeSec);
    const nF = Math.max(1, state.numFrames - 1);
    const tFail = Math.max(0, Math.min(nF, spec.failure.pause_frame));
    updateRoadmap(act, f);
    positionInstruction(act, f);
    const isStage1 = act <= 1;
    const replay = act === ACT_KEYS.length - 1;
    $("s1View").hidden = !isStage1 || state.paired;
    $("s23View").hidden = state.paired || isStage1 || replay;
    $("replay").hidden = !replay && !state.paired;
    fig.dataset.phase = isStage1 ? "stage1" : replay ? "replay" : "code";

    const ctrl = $("controls");
    if (!ctrl.hidden) {
      $("scrubber").value = String(Math.round((timeSec / state.duration) * 1000));
      $("ctrlTime").textContent = `${timeSec.toFixed(1)}s / ${state.duration.toFixed(1)}s`;
    }
    if (state.paired || replay) {
      renderComparison(act, f, tFail);
      if (isStage1 || replay) return;
    }

    if (isStage1) {
      const t = spec.timings_s;
      const available = t.act1_h3_fail + t.act0_source;
      const playTime = Math.max(.01, Math.min(available - 3.475, (tFail + 1) / 24));
      const i = Math.round(tFail * clamp01(timeSec / playTime));
      drawTo("s1SrcCanvas", getFrame("h3", i));
      drawTo("s1H3Canvas", getFrame("final", i));
      const opacity = ease((timeSec - playTime) / .28);
      for (const id of ["leftMarkers", "baselineMarkers", "leftReasons", "reasons"]) {
        $(id).style.opacity = opacity.toFixed(3);
      }
      for (const id of ["s1SourceCard", "s1H3Card"]) {
        $(id).classList.toggle("on-red", opacity > .5);
      }
      $("s1ArrFill").style.strokeDasharray = "244 300";
      $("s1ArrHead").classList.add("lit");
      return;
    }

    // Keep every explanation visible while the matching code appears.
    const lines = state.lines;
    const writing = act === 2;
    const position = writing ? f * lines.length : lines.length;
    if (!state.paired) $("codeRows").querySelectorAll(".code-row").forEach((row, i) => {
      const code = lines[i].code;
      const take = Math.ceil(clamp01((position - i) * 1.5) * code.length);
      row.classList.toggle("active-line", writing && Math.floor(position) === i);
      row.querySelector(".code-text").innerHTML = highlightPy(code.slice(0, take));
    });

    // Hold the same timestamp through code, noise addition and denoising.
    const diffusion = act === 4;
    $("denoiseTrack").hidden = !diffusion;
    $("codeMarkers").hidden = !writing || state.paired;
    $("codeMarkers").style.opacity = 1 - ease((f - .28) / .18);
    if (!diffusion) {
      paintMaskedVeil(0, 0);
      $("pythonLabel").textContent = "Python program";
      $("tzModel").textContent = writing && f < .52 ? "MiniMax-H3" : "Code draft";
      revealDraft(tFail, writing ? ease((f - .33) / .64) : 1);
      return;
    }
    const {sigma_start: sigma, shift} = spec.diffusion;
    const adding = f < .28;
    const progress = clamp01((f - .28) / .66);
    $("tzModel").textContent = adding ? "Code draft" : "Code as Causality";
    $("pythonLabel").textContent = adding ? "Diffusion · Adding noise" : "Diffusion · Denoising";
    setVar("--progress", (100 * clamp01(f / .94)) + "%");
    drawTo("stageMain", getFrame("draft", tFail));
    const final = getFrame("final", tFail);
    if (!adding && final) {
      const cv = $("stageMain"), ctx = cv.getContext("2d");
      ctx.save();
      ctx.globalAlpha = ease((progress - .12) / .72);
      ctx.drawImage(final, 0, 0, cv.width, cv.height);
      ctx.restore();
    }
    const strength = adding ? ease(f / .28) : sigmaAtProgress(progress, sigma, shift) / sigma;
    paintMaskedVeil(Math.min(.92, (.35 + .65 * sigma) * strength), Math.floor(f * (adding ? 36 : 48)));
  }

  function stepPlay(now) {
    if (!state.playing) return;
    let t = state.playBase + (now - state.playT0) / 1000;
    if (t >= state.duration) {
      state.playBase = 0;
      state.playT0 = now;
      t = 0;
    }
    renderAt(t);
    state.raf = requestAnimationFrame(stepPlay);
  }

  function setupInteractive() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "export") {
      document.body.classList.add("export-mode");
      return;
    }
    $("controls").hidden = false;
    $("playBtn").addEventListener("click", () => {
      state.playing = !state.playing;
      $("playBtn").textContent = state.playing ? "Pause" : "Play";
      if (state.playing) {
        state.playT0 = performance.now();
        state.raf = requestAnimationFrame(stepPlay);
      } else {
        cancelAnimationFrame(state.raf);
      }
    });
    $("scrubber").addEventListener("input", (ev) => {
      state.playing = false;
      $("playBtn").textContent = "Play";
      cancelAnimationFrame(state.raf);
      const t = (Number(ev.target.value) / 1000) * state.duration;
      state.playBase = t;
      renderAt(t);
    });
  }

  window.__TEASER__ = {
    loadCase,
    renderAt,
    getDuration: () => state.duration,
    getActMidpoints: () => {
      const t = state.spec.timings_s;
      let acc = 0;
      const pts = {};
      for (const k of ACT_KEYS) {
        const d = Number(t[k]);
        pts[k] = { start: acc, mid: acc + d * 0.5, end: acc + d };
        acc += d;
      }
      return pts;
    },
  };

  window.addEventListener("DOMContentLoaded", setupInteractive);
})();
