(() => {
  "use strict";
  const SITE = window.SITE;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cut = (id, leaf) => `media/cut/${id}-${leaf}`;
  const NS = "http://www.w3.org/2000/svg";

  function el(tag, props = {}, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else node.setAttribute(k, v);
    }
    node.append(...kids);
    return node;
  }

  if ("serviceWorker" in navigator && window.caches) {
    navigator.serviceWorker.register("./sw.js", { scope: "./", updateViaCache: "none" }).catch(() => {});
  }

  function outline(svg, shapes, size) {
    svg.setAttribute("viewBox", `0 0 ${size.w} ${size.h}`);
    const contour = points => "M" + points.map(([x, y]) => `${(x * size.w).toFixed(1)} ${(y * size.h).toFixed(1)}`).join("L") + "Z";
    svg.replaceChildren(...shapes.map((shape, i) => {
      const path = document.createElementNS(NS, "path");
      // A single tracked object can have disconnected parts, such as a sleeve behind hair.
      path.setAttribute("d", [shape.points, ...(shape.parts || [])].map(contour).join(" "));
      path.setAttribute("pathLength", "1");
      path.style.setProperty("--i", i);
      return path;
    }));
  }

  // Use a side label when the space above an object contains a face or the stream of wine.
  function labels(shapes) {
    const groups = new Map();
    for (const shape of shapes) {
      const top = shape.points.reduce((a, b) => (b[1] < a[1] ? b : a));
      const xs = shape.points.map(p => p[0]);
      const entry = groups.get(shape.name) || { n: 0, x0: 1, x1: 0, y: 1, side: shape.side };
      entry.n += 1;
      entry.x0 = Math.min(entry.x0, ...xs);
      entry.x1 = Math.max(entry.x1, ...xs);
      entry.y = Math.min(entry.y, top[1]);
      groups.set(shape.name, entry);
    }
    return [...groups].map(([name, g]) => {
      const tag = el("span", { text: g.n > 1 ? `${name} × ${g.n}` : name });
      if (g.side) {
        tag.className = "beside";
        tag.style.left = (g.x1 * 100).toFixed(2) + "%";
        tag.style.top = Math.max(g.y * 100, 29).toFixed(2) + "%";
      } else {
        tag.style.left = ((g.x0 + g.x1) / 2 * 100).toFixed(2) + "%";
        tag.style.top = Math.max(g.y * 100, 13).toFixed(2) + "%";
      }
      return tag;
    });
  }

  /* ---------- teaser ---------- */
  function hero(outlines, cuts) {
    const root = $("#how"), stage = $("#hzStage"), seg = $("#hzSeg");
    const first = $("#hzFirst"), render = $("#hzRender"), ours = $("#hzOurs");
    const steps = $$("#hzSteps li"), stops = $$("#hzRail li");
    const choices = $$("button", seg);
    let choice = choices[0], picked = false, visible = false, token = { live: false };
    const current = () => SITE.hero[choice.dataset.mode];

    const STOP = Symbol("stop");
    const wait = (ms, tok) => new Promise((res, rej) => setTimeout(() => (tok.live ? res() : rej(STOP)), ms));
    const guard = tok => { if (!tok.live) throw STOP; };

    function playThrough(video, tok) {
      return new Promise((res, rej) => {
        // The new clip's metadata may still be loading when a button is pressed.
        let limit = setTimeout(done, 15000);
        function playing() {
          clearTimeout(limit);
          limit = setTimeout(done, ((video.duration || 6) + 1.5) * 1000);
        }
        function done() {
          clearTimeout(limit);
          video.removeEventListener("playing", playing);
          video.removeEventListener("ended", done);
          video.removeEventListener("error", done);
          tok.live ? res() : rej(STOP);
        }
        video.addEventListener("playing", playing);
        video.addEventListener("ended", done);
        video.addEventListener("error", done);
        try { video.currentTime = 0; } catch (err) { /* not seekable yet */ }
        const started = video.play();
        if (started) started.catch(done);
      });
    }

    function tween(name, from, to, ms, tok) {
      return new Promise((res, rej) => {
        const t0 = performance.now();
        (function frame(now) {
          if (!tok.live) return rej(STOP);
          const p = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - p, 3);
          stage.style.setProperty(name, (from + (to - from) * e).toFixed(4));
          p < 1 ? requestAnimationFrame(frame) : res();
        })(t0);
      });
    }

    function mark(step) {
      root.dataset.step = step;
      root.style.setProperty("--s", step);
      stops.forEach((li, i) => {
        li.classList.toggle("done", i <= step);
        $("button", li).setAttribute("aria-current", i === step ? "step" : "false");
      });
      label(step);
    }

    function label(i) {
      $("#hzTag").textContent = current().tags[i] || "";
    }

    function write(count) {
      const cfg = current();
      steps.forEach((li, i) => {
        li.classList.toggle("on", i < count);
        li.classList.remove("typing");
        $("code", li).textContent = cfg.steps[i][1];
      });
    }

    // Put every layer in the state it has once `step` is complete.
    function settle(step, shown = true) {
      [first, render, ours].forEach(v => v.pause());
      stage.style.setProperty("--stage", shown ? 1 : 0);
      stage.className = "hz-stage";
      stage.classList.toggle("held", step >= 0);
      stage.classList.toggle("tracked", step === 1);
      stage.classList.toggle("final", step >= 3);
      stage.classList.toggle("done", step >= 3);
      stage.style.setProperty("--wipe", step >= 2 ? 1 : 0);
      stage.style.setProperty("--wiping", 0);
      write(step >= 2 ? 3 : 0);
      mark(step);
    }

    function load() {
      const cfg = current(), id = cfg.id, size = cuts[id].stage;
      stage.style.setProperty("--ar", `${size.w}/${size.h}`);
      first.poster = cut(id, "first.jpg");
      render.poster = cut(id, "draft.jpg");
      ours.poster = cut(id, "final.jpg");
      if (!still) {
        first.src = cut(id, "first.mp4");
        render.src = cut(id, "render.mp4");
        ours.src = cut(id, "ours.mp4");
      }
      $("#hzHold").src = cut(id, "first.jpg");
      $("#hzDraft").src = cut(id, "draft.jpg");
      $("#hzFinal").src = cut(id, "final.jpg");
      outline($("#hzSvg"), outlines[id], size);
      $("#hzLabs").replaceChildren(...labels(outlines[id]));
      $("#hzAsk").textContent = cfg.ask;
      stops.forEach((li, i) => {
        $("b", li).textContent = cfg.stops[i][0];
        $("span", li).textContent = cfg.stops[i][1];
      });
      steps.forEach((li, i) => { $("b", li).textContent = cfg.steps[i][0]; });
      choices.forEach(b => b.setAttribute("aria-pressed", String(b === choice)));
    }

    async function type(li, text, tok) {
      const code = $("code", li);
      li.classList.add("on", "typing");
      for (let n = 0; n <= text.length; n++) {
        code.textContent = text.slice(0, n);
        await wait(26, tok);
      }
      li.classList.remove("typing");
    }

    async function run(from) {
      token.live = false;
      const tok = token = { live: true };
      const cfg = current();
      try {
        settle(from - 1);
        if (from <= 0) {
          stage.classList.remove("held");
          write(0);
          mark(0);
          await playThrough(first, tok);
          stage.classList.add("held");
          await wait(700, tok);
        }
        if (from <= 1) {
          mark(1);
          stage.classList.add("held", "tracked");
          await wait(2600, tok);
        }
        if (from <= 2) {
          mark(2);
          label(1);
          stage.classList.add("held", "tracked");
          write(0);
          for (let i = 0; i < steps.length; i++) {
            await type(steps[i], cfg.steps[i][1], tok);
            await wait(320, tok);
          }
          label(2);
          stage.classList.remove("tracked");
          stage.style.setProperty("--wiping", 1);
          await tween("--wipe", 0, 1, 950, tok);
          stage.style.setProperty("--wiping", 0);
          await wait(1300, tok);
        }
        mark(3);
        write(3);
        stage.style.setProperty("--wipe", 1);
        stage.classList.add("rendering");
        await playThrough(render, tok);
        stage.classList.add("replay");
        await playThrough(ours, tok);
        stage.classList.add("done");
        await wait(2600, tok);
        if (!picked) {
          stage.style.setProperty("--stage", 0);
          await wait(360, tok);
          choice = choices[(choices.indexOf(choice) + 1) % choices.length];
          load();
          settle(-1, false);
          await wait(120, tok);
        }
        guard(tok);
        run(0);
      } catch (err) {
        if (err !== STOP) throw err;
      }
    }

    function go(step) {
      if (still || !visible) { token.live = false; settle(step); return; }
      run(step);
    }

    choices.forEach(button => button.addEventListener("click", () => {
      picked = true;
      if (choice !== button) {
        choice = button;
        load();
      }
      go(still ? 3 : 0);
    }));
    stops.forEach((li, i) => $("button", li).addEventListener("click", () => { picked = true; go(i); }));

    load();
    settle(still ? 3 : -1);
    if (still) return;
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === visible) return;
      visible = entry.isIntersecting;
      if (visible) run(0);
      else { token.live = false; [first, render, ours].forEach(v => v.pause()); }
    }, { threshold: 0.35 }).observe(stage);
  }

  /* ---------- insight ---------- */
  function why(outlines, cuts) {
    const { id, cards } = SITE.why, size = cuts[id].stage;
    $("#whyGrid").append(...cards.map(card => {
      const tile = el("div", { class: "tile" });
      const image = { track: "first.jpg", draft: "draft.jpg", noise: "noise.jpg" }[card.view];
      tile.append(el("img", { src: cut(id, image), alt: "", loading: "lazy", width: size.w, height: size.h }));
      if (card.view === "track") {
        const svg = document.createElementNS(NS, "svg");
        svg.setAttribute("preserveAspectRatio", "none");
        svg.setAttribute("aria-hidden", "true");
        outline(svg, outlines[id], size);
        tile.append(svg);
      }
      if (card.code) tile.append(el("code", { text: card.code }));
      return el("article", { class: "why-card" }, tile, el("b", { text: card.title }), el("p", { text: card.text }));
    }));
  }

  /* ---------- world model ---------- */
  const pairs = new Map();
  const start = pair => { if (!still) pair.videos.forEach(v => v.play().catch(() => {})); };
  const watcher = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const pair = pairs.get(entry.target);
      pair.seen = entry.isIntersecting;
      if (pair.seen) { start(pair); pair.enter(); }
      else pair.videos.forEach(v => v.pause());
    }
  }, { threshold: 0.25 });

  // A tapered arrow along a curve: thin where the code ends, thick where the video begins.
  let arrows = 0;
  function arrow() {
    const id = `arrow${arrows++}`, svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "arrow");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = `<defs><linearGradient id="${id}g" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="var(--blue)" stop-opacity=".28"/><stop offset=".6" stop-color="var(--blue)"/></linearGradient>
      <mask id="${id}m" maskUnits="userSpaceOnUse" x="-40" y="-40" width="900" height="900"><path class="arrow-line" pathLength="1"/></mask></defs>
      <path class="arrow-shaft" mask="url(#${id}m)" fill="url(#${id}g)"/><path class="arrow-head"/>`;
    return svg;
  }
  function bend(svg, a, b, c, d, k = 1) {
    const at = t => {
      const u = 1 - t, k = [0, 1].map(i => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]);
      const v = [0, 1].map(i => u * u * (b[i] - a[i]) + 2 * u * t * (c[i] - b[i]) + t * t * (d[i] - c[i])), n = Math.hypot(...v);
      return [...k, v[0] / n, v[1] / n];
    };
    const put = pts => "M" + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L") + "Z";
    const left = [], right = [];
    for (let i = 0; i <= 28; i++) {
      const t = i / 28, [x, y, dx, dy] = at(t), w = (.8 + 1.9 * t) * k;
      left.push([x - dy * w, y + dx * w]);
      right.unshift([x + dy * w, y - dx * w]);
    }
    const [x, y, dx, dy] = at(1), wing = side => [x - (dx * 6.5 + dy * side) * k, y - (dy * 6.5 - dx * side) * k];
    $(".arrow-shaft", svg).setAttribute("d", put([...left, ...right]));
    $(".arrow-head", svg).setAttribute("d", put([[x + dx * 19 * k, y + dy * 19 * k], wing(11.5), [x - dx, y - dy], wing(-11.5)]));
    $(".arrow-line", svg).setAttribute("d", `M${a}C${b} ${c} ${d}`);
    const fade = $("linearGradient", svg);
    [["x1", a[0]], ["y1", a[1]], ["x2", d[0]], ["y2", d[1]]].forEach(([k, v]) => fade.setAttribute(k, v));
  }
  // Beside the code it sweeps right and lands on the result's edge. From above, it drops between
  // the two results and hooks into the right one. In one column it leads down to it.
  function aim(svg, flow, law, tile, rival, label) {
    const box = flow.getBoundingClientRect(), card = law.getBoundingClientRect(), goal = tile.getBoundingClientRect();
    if (!box.width || !goal.width) return;
    const top = card.bottom - box.top + 9, left = rival.getBoundingClientRect().right;
    if (left < goal.left && goal.top > card.bottom) {
      const gap = goal.left - left, x = left - box.left, y = goal.top - box.top;
      if (gap > 60) {
        const from = x + gap / 2 - 9, end = x + gap - 23, low = y + 44;
        bend(svg, [from, top], [from, top + (low - top) * .62], [from + (end - from) * .12, low - 6], [end, low]);
      } else {
        // Start as far left as the label leaves room, then round the corner of the left video.
        const text = document.createRange();
        text.selectNodeContents(label);
        const from = x - Math.max(0, Math.min(30, left - text.getBoundingClientRect().right - 10)), low = y + 18;
        bend(svg, [from, top], [from, top + (low - top) * .4], [x - 4 + Math.max(0, from - x + 11) * .35, low - 11], [x + gap - 14, low], .8);
      }
    } else if (goal.left > card.right) {
      const from = card.width * .4, reach = goal.left - box.left - 25 - from;
      const drop = Math.min(goal.height - 26, Math.max(goal.height * .76, top + 58)) - top;
      bend(svg, [from, top], [from - 2, top + drop * .85], [from + reach * .34, top + drop * 1.22], [from + reach, top + drop + 2]);
    } else {
      const mid = box.width / 2;
      bend(svg, [mid - 30, top], [mid - 30, top + 44], [mid + 22, top + 18], [mid + 22, top + 64]);
    }
  }

  // Code may wrap after an operator. The unwritten part keeps its space, so nothing moves while it types.
  function codeText(text, from, to) {
    const out = document.createDocumentFragment();
    let run = "";
    for (let i = from; i < to; i++) {
      run += text[i];
      if ("*,=+".includes(text[i]) && text[i + 1] !== "=") { out.append(run, document.createElement("wbr")); run = ""; }
    }
    out.append(run);
    return out;
  }

  const task = clip => clip.edit ? "Editing" : "Generation";

  // A picture on every case button. Pointing at it (or focusing it) enlarges it and plays the result.
  function caseButton(clip, cuts, pick) {
    const { h } = cuts[clip.id].cmp;
    const pic = el("span", { class: h > 420 ? "case-pic tall" : "case-pic" },
      el("img", { src: cut(clip.id, "mini.jpg"), alt: "", loading: "lazy", width: 480, height: 263 }));
    pic.style.setProperty("--ar", `584/${h}`);
    const glyph = el("i", { class: "case-play" });
    glyph.innerHTML = '<svg viewBox="0 0 12 12"><path d="M3.4 1.9v8.2L10 6z" fill="currentColor"/></svg>';
    pic.append(glyph, el("i", { class: "case-bar" }));
    const button = el("button", { class: "case", type: "button", "data-id": clip.id }, pic,
      el("span", { class: "case-text" }, el("b", { text: clip.chip }), el("small", { text: `${task(clip)} prompt` }), el("span", { text: clip.ask })));
    let timer = 0, video = null;

    function preview() {
      if (still || video || button.getAttribute("aria-pressed") === "true") return;
      clearTimeout(timer);
      button.classList.add("peek");
      timer = setTimeout(() => {
        const mine = video = el("video", { playsinline: "", loop: "", "aria-hidden": "true", tabindex: "-1" });
        mine.muted = true;
        mine.src = cut(clip.id, "cmp.mp4");
        mine.addEventListener("loadedmetadata", () => { mine.playbackRate = Math.min(2, Math.max(1, mine.duration / 6)); });
        mine.addEventListener("playing", () => { if (video === mine) pic.classList.add("live"); });
        $("img", pic).after(mine);
        mine.play().catch(() => {});
      }, 90);
    }
    function rest() {
      clearTimeout(timer);
      button.classList.remove("peek");
      pic.classList.remove("live");
      const old = video;
      video = null;
      if (old) setTimeout(() => { old.pause(); old.removeAttribute("src"); old.load(); old.remove(); }, 260);
    }
    button.addEventListener("pointerenter", event => { if (event.pointerType === "mouse") preview(); });
    button.addEventListener("pointerleave", rest);
    button.addEventListener("focus", () => { if (button.matches(":focus-visible")) preview(); });
    button.addEventListener("blur", rest);
    button.addEventListener("click", () => { rest(); pick(clip); });
    return button;
  }

  function world(cuts) {
    $("#worldRows").append(...SITE.world.map(row => {
      const groups = row.groups || [{ name: "", clips: row.clips }];
      const clips = groups.flatMap(group => group.clips);
      const lawTitle = el("b"), lawCode = el("code");
      const kind = el("span", { class: "duo-task" }), ask = el("p", { class: "duo-ask" });
      // The two results read the same file: one shows its left half, the other its right half.
      // An editing case also shows the video it starts from.
      const [source, base, ours] = [
        ["source", "Original video", "Input to both results"],
        ["base", "MiniMax-H3", "Prompt Enhancement", "by GPT-6.3 Astra"],
        ["ours", "Code as Causality", "Code a Program Guidance", "by GPT-6.3 Astra"]
      ].map(([side, name, text, author]) => {
        const video = el("video", { playsinline: "", preload: "none" });
        video.muted = true;
        video.controls = still;
        const cap = el("p");
        const note = el("span", {}, text, ...(author ? [" ", el("i", { text: author })] : []));
        return { video, cap, note, node: el("figure", { class: `duo-side ${side}` },
          el("div", { class: "duo-name" }, el("b", { text: name }), note), el("div", { class: "tile" }, video), cap) };
      });
      const law = el("div", { class: "law" }, lawTitle, lawCode), pointer = arrow();
      const flow = el("div", { class: "agent-flow" }, law, pointer);
      const agent = el("div", { class: "agent" },
        el("div", { class: "duo-name" }, el("b", { text: "Coding agent" }), el("span", { text: "wrote this line of Python" })),
        flow);
      const full = el("button", { class: "btn", type: "button" });
      full.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.6v8.8L10.4 6z" fill="currentColor"/></svg>Watch the walkthrough';
      const duo = el("div", { class: "duo" }, el("div", { class: "duo-trio" },
        el("div", { class: "duo-top" }, el("div", { class: "duo-prompt" }, kind, ask), full),
        source.node, base.node, agent, ours.node));
      const tile = $(".tile", ours.node), rival = $(".tile", base.node);
      const point = () => aim(pointer, flow, law, tile, rival, base.note);

      let current = null, writing = 0;
      const pair = { videos: [base.video, ours.video], seen: false, enter() { if (!still && !agent.dataset.wrote) write(); } };

      // Everything about a case except its videos and the typing.
      const LIMIT = 350;
      function lay(clip) {
        const { h } = cuts[clip.id].cmp;
        duo.classList.toggle("edit", Boolean(clip.edit));
        duo.style.setProperty("--ar", `584/${h}`);
        duo.style.setProperty("--fit", Math.min(1, LIMIT / h).toFixed(4));
        kind.textContent = `Video ${task(clip).toLowerCase()} prompt`;
        ask.textContent = clip.ask;
        lawTitle.textContent = clip.law[0];
        lawCode.replaceChildren(codeText(clip.law[1], 0, clip.law[1].length));
        base.cap.textContent = clip.base;
        ours.cap.textContent = clip.ours;
      }

      // On wide screens the stage keeps the height of the tallest case of its kind, so changing case does not
      // move the buttons. Only a switch between a generation and an editing case does.
      function reserve() {
        ["--tall", "--tall-edit"].forEach(name => duo.style.removeProperty(name));
        if (!matchMedia("(min-width:1000px)").matches) return;
        const tall = { "--tall": 0, "--tall-edit": 0 };
        for (const clip of clips) {
          lay(clip);
          const name = clip.edit ? "--tall-edit" : "--tall";
          tall[name] = Math.max(tall[name], duo.offsetHeight);
        }
        for (const [name, px] of Object.entries(tall)) duo.style.setProperty(name, `${px}px`);
        lay(current);
        point();
      }

      function write() {
        const text = current.law[1];
        clearTimeout(writing);
        agent.dataset.wrote = "1";
        agent.classList.remove("sent");
        ours.node.classList.remove("lit");
        lawCode.classList.add("typing");
        const step = Math.max(16, Math.min(34, 1100 / text.length));
        (function next(n) {
          lawCode.replaceChildren(
            el("span", { class: "w" }), el("span", { class: "g" }));
          lawCode.firstChild.append(codeText(text, 0, n));
          lawCode.lastChild.append(codeText(text, n, text.length));
          if (n < text.length) { writing = setTimeout(next, step, n + 1); return; }
          writing = setTimeout(() => {
            lawCode.classList.remove("typing");
            agent.classList.add("sent");
            ours.node.classList.add("lit");
          }, 180);
        })(0);
      }

      const buttons = new Map();
      function show(clip) {
        current = clip;
        buttons.forEach((button, id) => {
          button.setAttribute("aria-pressed", String(id === clip.id));
          button.classList.remove("next");
          button.style.removeProperty("--p");
        });
        lay(clip);
        point();
        pair.videos.forEach(video => video.pause());
        pair.videos = clip.edit ? [base.video, ours.video, source.video] : [base.video, ours.video];
        pair.videos.forEach(video => {
          const leaf = video === source.video ? "src" : "cmp";
          video.poster = cut(clip.id, `${leaf}.jpg`);
          video.src = cut(clip.id, `${leaf}.mp4`);
        });
        if (still || !pair.seen) {
          // A phone can scroll the stage offscreen while the previous line is still typing.
          clearTimeout(writing);
          delete agent.dataset.wrote;
          lawCode.classList.remove("typing");
          ours.node.classList.remove("lit");
          agent.classList.toggle("sent", still);
        } else write();
        if (pair.seen) start(pair);
      }

      function pick(clip) {
        show(clip);
        // On a phone the buttons sit below the stage. Bring the stage back into view.
        if (duo.getBoundingClientRect().top < 60) duo.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
      }

      // The original is a file of its own. Keep it on the same frame as the results.
      const sync = () => {
        const { video } = source, lead = base.video;
        if (current.edit && !lead.paused && !video.seeking && Math.abs(video.currentTime - lead.currentTime) > .08) video.currentTime = lead.currentTime;
      };
      source.video.addEventListener("playing", sync);
      base.video.addEventListener("timeupdate", () => {
        const { currentTime, duration } = base.video;
        if (duration) buttons.get(current.id).style.setProperty("--p", (currentTime / duration).toFixed(3));
        if (!still) sync();
      });
      base.video.addEventListener("ended", () => {
        pair.videos.forEach(v => { v.currentTime = 0; });
        if (pair.seen) start(pair);
        // Only after the main comparison has played through does the row point to another case.
        buttons.get(clips[(clips.indexOf(current) + 1) % clips.length].id).classList.add("next");
      });

      const cases = el("div", { class: groups.length > 1 ? "cases grouped" : "cases", role: "group", "aria-label": `${row.title} examples` },
        ...groups.map(group => {
          const list = el("div", { class: "case-list" }, ...group.clips.map(clip => {
            const button = caseButton(clip, cuts, pick);
            buttons.set(clip.id, button);
            return button;
          }));
          if (!group.name) return list;
          return el("div", { class: "case-group", role: "group", "aria-label": group.name }, el("p", { class: "case-kind", text: group.name }), list);
        }));

      full.addEventListener("click", () => film(current.id));
      show(clips[0]);
      pairs.set(duo, pair);
      watcher.observe(duo);
      const sized = new ResizeObserver(point);
      [flow, law, tile].forEach(node => sized.observe(node));
      let width = 0;
      new ResizeObserver(([entry]) => {
        if (entry.contentRect.width === width) return;
        width = entry.contentRect.width;
        reserve();
      }).observe(duo);
      document.fonts?.ready.then(reserve);
      return el("article", { class: "wm", id: `world-${row.id}` },
        el("div", { class: "wm-head" }, el("h3", { text: row.title }), el("p", { text: row.text })), duo, cases);
    }));
  }

  /* ---------- walkthroughs ---------- */
  const titles = new Map(SITE.films);
  const dialog = $("#film"), filmVideo = $("#filmVideo");

  function film(id) {
    filmVideo.poster = `media/${id}.jpg`;
    filmVideo.src = navigator.connection?.saveData ? `media/${id}-fast.mp4` : `media/${id}.mp4`;
    dialog.setAttribute("aria-label", titles.get(id) || "Walkthrough");
    pairs.forEach(pair => pair.videos.forEach(v => v.pause()));
    dialog.showModal();
    filmVideo.play().catch(() => {});
  }
  dialog.addEventListener("close", () => {
    filmVideo.pause();
    filmVideo.removeAttribute("src");
    filmVideo.load();
    pairs.forEach(pair => { if (pair.seen) start(pair); });
  });
  dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
  $("#filmClose").addEventListener("click", () => dialog.close());

  function examples() {
    $("#exGrid").append(...SITE.films.map(([id, title]) => {
      const item = el("button", { class: "ex-item", type: "button", "aria-label": `Play: ${title}`, title },
        el("img", { src: `media/${id}-thumb.jpg`, alt: "", loading: "lazy" }));
      item.addEventListener("click", () => film(id));
      return item;
    }));
  }

  // The sections get their height after load. Earlier links to the game used #pusht.
  function follow() {
    const id = location.hash === "#pusht" ? "interactive-demo" : location.hash.slice(1);
    const target = id && document.getElementById(id);
    if (target) target.scrollIntoView();
  }
  addEventListener("hashchange", follow);

  Promise.all([fetch("outlines.json?v=38").then(r => r.json()), fetch("cuts.json?v=38").then(r => r.json())])
    .then(([outlines, cuts]) => {
      hero(outlines, cuts);
      why(outlines, cuts);
      world(cuts);
      examples();
      follow();
    });
})();
