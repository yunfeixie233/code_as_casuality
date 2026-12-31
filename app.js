(() => {
  "use strict";
  const SITE = window.SITE;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const revisions = new Map();
  const version = id => revisions.has(id) ? `?v=${revisions.get(id)}` : "";
  const cut = (id, leaf) => `media/cut/${id}-${leaf}` +
    (/^(cmp|src)\./.test(leaf) ? version(id) : "");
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
  // `zoom` is how much the stage enlarges a frame that is taller than the stage.
  function labels(shapes, zoom) {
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
      const y = (.5 + (g.y - .5) * zoom) * 100;
      const tag = el("span", { text: g.n > 1 ? `${name} × ${g.n}` : name });
      if (g.side) {
        tag.className = "beside";
        tag.style.left = (g.x1 * 100).toFixed(2) + "%";
        tag.style.top = Math.max(y, 29).toFixed(2) + "%";
      } else {
        tag.style.left = ((g.x0 + g.x1) / 2 * 100).toFixed(2) + "%";
        tag.style.top = Math.max(y, 13).toFixed(2) + "%";
      }
      return tag;
    });
  }

  /* ---------- pause and play ---------- */
  // A click or tap anywhere on a video pauses or plays every video of its set. Pressing and holding pauses too.
  // The button in the middle shows which of the two comes next. It also takes the keyboard.
  const HOLD = 260;
  function pausable(tiles, stop, resume) {
    if (still) return { paused: false, release() {} };
    let paused = false;

    const buttons = tiles.map((tile, i) => {
      const button = el("button", { class: "pause", type: "button", "aria-label": "Pause these videos" });
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="bars" d="M8.6 5.5v13M15.4 5.5v13"/><path class="tri" d="M8 4.9c0-.8.9-1.3 1.6-.9l10.6 7.1c.6.4.6 1.4 0 1.8L9.6 20c-.7.4-1.6-.1-1.6-.9z"/></svg>';
      if (i) button.tabIndex = -1;
      let timer = 0, away = 0, press = null;

      function show(ms) {
        clearTimeout(timer);
        button.classList.add("show");
        timer = setTimeout(() => button.classList.remove("show"), ms);
      }
      function flip() {
        set(!paused);
        if (!paused) show(650);
      }
      tile.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button) return;
        press = { x: event.clientX, y: event.clientY, touch: event.pointerType !== "mouse", moved: false, at: 0 };
        if (!paused) away = setTimeout(() => { press.at = performance.now(); flip(); }, HOLD);
      });
      tile.addEventListener("pointermove", event => {
        if (event.pointerType === "mouse" && !press) show(1600);
        if (!press || Math.hypot(event.clientX - press.x, event.clientY - press.y) < 12) return;
        press.moved = true;
        clearTimeout(away);
      });
      tile.addEventListener("pointerup", () => {
        clearTimeout(away);
        if (press && !press.moved && !press.at) flip();
        press = null;
      });
      tile.addEventListener("pointercancel", () => {
        clearTimeout(away);
        // The finger rested on the video for a moment and then scrolled the page. That is not a hold.
        if (press?.at && performance.now() - press.at < 500) set(false);
        press = null;
      });
      tile.addEventListener("pointerleave", event => {
        clearTimeout(away);
        press = null;
        if (event.pointerType === "mouse") button.classList.remove("show");
      });
      // A long touch would open the browser's own menu for the video.
      tile.addEventListener("contextmenu", event => {
        if (press?.touch) event.preventDefault();
        else { clearTimeout(away); press = null; }
      });
      tile.addEventListener("dragstart", event => event.preventDefault());
      // The pointer goes through the button to the video, so only the keyboard and screen readers click it.
      button.addEventListener("click", flip);
      tile.classList.add("pausable");
      tile.append(button);
      return { button, show };
    });

    function set(on) {
      if (on === paused) return;
      paused = on;
      on ? stop() : resume();
      buttons.forEach(({ button, show }) => {
        button.classList.toggle("on", on);
        // Paused, it soon fades to a trace, so it does not cover the frame the reader stopped to look at.
        if (on) show(1600);
        else button.classList.remove("show");
        button.setAttribute("aria-label", on ? "Play these videos" : "Pause these videos");
      });
    }
    return { get paused() { return paused; }, release() { set(false); } };
  }

  /* ---------- teaser ---------- */
  function hero(outlines, cuts) {
    const root = $("#how"), stage = $("#hzStage"), prompt = $("#hzAsk"), code = $(".hz-code", root);
    const first = $("#hzFirst"), render = $("#hzRender"), ours = $("#hzOurs");
    const steps = $$("#hzSteps li"), stops = $$("#hzRail li");
    const picks = $$("#hzSeg .pick"), numbers = $$("#hzSeg .pick-n");
    const cases = Object.values(SITE.hero);
    // Every visit opens on one of the four at random. The others follow in order.
    let index = Math.floor(Math.random() * cases.length), visible = false, token = { live: false };
    const current = () => cases[index];

    // One size for all four, so the page below stays put when the case changes.
    const RATIO = 1280 / 704;
    stage.style.setProperty("--ar", RATIO);

    // Milliseconds for each part of a case, and seconds for the render clip.
    const PACE = { hold: 700, track: 2600, key: 26, line: 320, wipe: 950, draft: 1300, end: 2600 }, RENDER = 3;
    function plan({ id, steps }) {
      const size = cuts[id].stage;
      return [
        size.first * 1000 + PACE.hold,
        PACE.track,
        steps.reduce((sum, [, line]) => sum + line.length * PACE.key + PACE.line, 0) + PACE.wipe + PACE.draft,
        (RENDER + size.ours) * 1000 + PACE.end
      ];
    }
    let past = 0, total = 1;
    const sum = list => list.reduce((a, b) => a + b, 0);
    const paint = ms => cards[index].style.setProperty("--p", Math.min(1, (past + ms) / total).toFixed(4));

    // Everything runs on one clock. Pausing the teaser stops the clock, its videos and any motion under way.
    const STOP = Symbol("stop");
    let playing = null, moving = [];
    const grip = pausable([stage], () => {
      [first, render, ours, ...loops].forEach(v => v.pause());
      moving = root.getAnimations({ subtree: true }).filter(a => a.playState === "running" && !a.effect.target.closest(".pause"));
      moving.forEach(a => a.pause());
    }, () => {
      moving.forEach(a => { if (a.playState === "paused") a.play(); });
      moving = [];
      if (playing) playing();
      roll();
    });

    function clock(tok, each) {
      return new Promise((res, rej) => {
        let spent = 0, last = performance.now();
        (function frame(now) {
          if (!tok.live) return rej(STOP);
          if (!grip.paused) spent += Math.min(100, Math.max(0, now - last));
          last = now;
          each(spent) ? res() : requestAnimationFrame(frame);
        })(last);
      });
    }
    async function spend(ms, tok, each) {
      await clock(tok, t => {
        const p = Math.min(1, t / ms);
        if (each) each(p);
        paint(p * ms);
        return p === 1;
      });
      past += ms;
    }

    async function playThrough(video, seconds, tok) {
      // The new clip may still be loading when a button is pressed.
      let over = false, now = 0, limit = 15000;
      const end = () => { over = true; };
      const began = () => { limit = now + ((video.duration || 6) + 1.5) * 1000; };
      const play = () => video.play().catch(err => { if (err.name !== "AbortError") end(); });
      video.addEventListener("playing", began);
      video.addEventListener("ended", end);
      video.addEventListener("error", end);
      try { video.currentTime = 0; } catch (err) { /* not seekable yet */ }
      playing = play;
      play();
      try {
        await clock(tok, t => {
          now = t;
          paint(video.currentTime * 1000);
          return over || t > limit;
        });
        past += seconds * 1000;
      } finally {
        if (playing === play) playing = null;
        video.removeEventListener("playing", began);
        video.removeEventListener("ended", end);
        video.removeEventListener("error", end);
      }
    }

    const ease = p => 1 - Math.pow(1 - p, 3);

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
      ["held", "tracked", "rendering", "replay", "final", "done"].forEach(name => stage.classList.remove(name));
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
      first.poster = cut(id, "first.jpg");
      render.poster = cut(id, "draft.jpg");
      ours.poster = cut(id, "final.jpg");
      if (!still) {
        first.src = cut(id, "first.mp4");
        render.src = cut(id, "render.mp4");
        ours.src = cut(id, "ours.mp4");
        new Image().src = cut(cases[(index + 1) % cases.length].id, "first.jpg");
      }
      $("#hzHold").src = cut(id, "first.jpg");
      $("#hzDraft").src = cut(id, "draft.jpg");
      $("#hzFinal").src = cut(id, "final.jpg");
      outline($("#hzSvg"), outlines[id], size);
      $("#hzLabs").replaceChildren(...labels(outlines[id], RATIO * size.h / size.w));
      prompt.textContent = cfg.ask;
      stops.forEach((li, i) => {
        $("b", li).textContent = cfg.stops[i][0];
        $("span", li).textContent = cfg.stops[i][1];
      });
      steps.forEach((li, i) => { $("b", li).textContent = cfg.steps[i][0]; });
      total = sum(plan(cfg));
      picks.forEach((pick, i) => {
        const on = Boolean(i) === Boolean(cfg.edit);
        pick.classList.toggle("on", on);
        $(".pick-kind", pick).setAttribute("aria-pressed", String(on));
      });
      [numbers, cards].forEach(list => list.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index))));
      cards.forEach(card => card.style.removeProperty("--p"));
    }

    async function type(li, text, tok) {
      const line = $("code", li);
      li.classList.add("on", "typing");
      await spend(text.length * PACE.key, tok, p => { line.textContent = text.slice(0, Math.round(p * text.length)); });
      li.classList.remove("typing");
    }

    async function run(from) {
      token.live = false;
      const tok = token = { live: true };
      const cfg = current(), size = cuts[cfg.id].stage;
      past = sum(plan(cfg).slice(0, from));
      try {
        settle(from - 1);
        if (from <= 0) {
          stage.classList.remove("held");
          write(0);
          mark(0);
          await playThrough(first, size.first, tok);
          stage.classList.add("held");
          await spend(PACE.hold, tok);
        }
        if (from <= 1) {
          mark(1);
          stage.classList.add("held", "tracked");
          await spend(PACE.track, tok);
        }
        if (from <= 2) {
          mark(2);
          label(1);
          stage.classList.add("held", "tracked");
          write(0);
          for (let i = 0; i < steps.length; i++) {
            await type(steps[i], cfg.steps[i][1], tok);
            await spend(PACE.line, tok);
          }
          label(2);
          stage.classList.remove("tracked");
          stage.style.setProperty("--wiping", 1);
          await spend(PACE.wipe, tok, p => stage.style.setProperty("--wipe", ease(p).toFixed(4)));
          stage.style.setProperty("--wiping", 0);
          await spend(PACE.draft, tok);
        }
        mark(3);
        write(3);
        stage.style.setProperty("--wipe", 1);
        stage.classList.add("rendering");
        await playThrough(render, RENDER, tok);
        stage.classList.add("replay");
        await playThrough(ours, size.ours, tok);
        stage.classList.add("done");
        await spend(PACE.end, tok);
        stage.style.setProperty("--stage", 0);
        await clock(tok, t => t > 360);
        index = (index + 1) % cases.length;
        load();
        settle(-1, false);
        await clock(tok, t => t > 120);
        run(0);
      } catch (err) {
        if (err !== STOP) throw err;
      }
    }

    function go(step) {
      grip.release();
      if (still || !visible) { token.live = false; settle(step); return; }
      run(step);
    }
    function choose(i) {
      if (i !== index) {
        index = i;
        load();
      }
      go(still ? 3 : 0);
      // The small videos sit below the stage. Bring the stage back into view.
      if (stage.getBoundingClientRect().top < 64) root.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
    }

    const loops = [];
    const cards = cases.map((cfg, i) => {
      const loop = el("video", { playsinline: "", loop: "", preload: "none", poster: cut(cfg.id, "loop.jpg"), "aria-hidden": "true", tabindex: "-1" });
      loop.muted = true;
      loops.push(loop);
      const kind = cfg.edit ? "Video editing" : "Video generation";
      const card = el("button", { class: "case shot", type: "button", title: cfg.name, "aria-label": `${i + 1}. ${kind}: ${cfg.name}` },
        el("span", { class: "case-pic" }, loop, el("i", { class: "case-n", text: i + 1 }), el("i", { class: "case-bar" })),
        el("span", { class: "case-text" }, el("b", { text: cfg.name }), el("small", { text: kind })));
      card.addEventListener("click", () => choose(i));
      numbers[i].title = cfg.name;
      numbers[i].setAttribute("aria-label", `${i + 1}. ${cfg.name}`);
      numbers[i].addEventListener("click", () => choose(i));
      return card;
    });
    const reel = $("#hzReel");
    reel.append(...cards);
    picks.forEach((pick, side) => $(".pick-kind", pick).addEventListener("click", () => {
      // A task opens on its first video. Pressing it again moves to its other one.
      const mine = cases.flatMap((cfg, i) => (Boolean(cfg.edit) === Boolean(side) ? [i] : []));
      choose(mine[(mine.indexOf(index) + 1) % mine.length]);
    }));
    stops.forEach((li, i) => $("button", li).addEventListener("click", () => go(i)));

    // The four small videos play while they are on screen.
    let near = false;
    function roll() {
      loops.forEach((loop, i) => {
        if (!near || grip.paused) return loop.pause();
        if (!loop.src) loop.src = cut(cases[i].id, "loop.mp4");
        loop.play().catch(() => {});
      });
    }

    // Keep room for the longest prompt and program, so a new case never moves the page.
    function reserve() {
      const fill = [
        ["--ask", prompt, (box, cfg) => { box.textContent = cfg.ask; }],
        ["--code", code, (box, cfg) => $$("li", box).forEach((li, i) => {
          li.className = "on";
          $("b", li).textContent = cfg.steps[i][0];
          $("code", li).textContent = cfg.steps[i][1];
        })]
      ];
      for (const [name, box, put] of fill) {
        const twin = box.cloneNode(true);
        [twin, ...$$("[id]", twin)].forEach(node => node.removeAttribute("id"));
        twin.style.cssText = `position:absolute;visibility:hidden;min-height:0;align-self:start;width:${box.offsetWidth}px`;
        root.append(twin);
        const tall = cases.map(cfg => { put(twin, cfg); return twin.offsetHeight; });
        twin.remove();
        root.style.setProperty(name, `${Math.max(...tall)}px`);
      }
    }

    load();
    settle(still ? 3 : -1);
    let width = 0;
    new ResizeObserver(([entry]) => {
      if (entry.contentRect.width === width) return;
      width = entry.contentRect.width;
      reserve();
    }).observe(root);
    document.fonts?.ready.then(reserve);
    if (still) return;
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === visible) return;
      visible = entry.isIntersecting;
      if (grip.paused) return;
      if (!visible) { token.live = false; [first, render, ours].forEach(v => v.pause()); }
      else if (!token.live) run(0);
    }, { threshold: 0.35 }).observe(stage);
    new IntersectionObserver(([entry]) => { near = entry.isIntersecting; roll(); }).observe(reel);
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
  const start = pair => { if (!still && !pair.grip.paused) pair.videos.forEach(v => v.play().catch(() => {})); };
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
      const defaultBaselineNote = [...base.note.childNodes];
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

      // Pausing one video stops every video of this comparison, all on the same frame.
      const grip = pausable([source, base, ours].map(side => $(".tile", side.node)), () => {
        pair.videos.forEach(video => video.pause());
        const { currentTime } = base.video;
        pair.videos.forEach(video => { if (video.readyState && video.currentTime !== currentTime) video.currentTime = currentTime; });
      }, () => start(pair));

      let current = null, writing = 0;
      const pair = { videos: [base.video, ours.video], grip, seen: false, enter() { if (!still && !agent.dataset.wrote) write(); } };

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
        base.note.replaceChildren(...(clip.baselineNote ? [clip.baselineNote] : defaultBaselineNote));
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
        grip.release();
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
    filmVideo.src = `media/${id}${navigator.connection?.saveData ? "-fast" : ""}.mp4${version(id)}`;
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

  /* ---------- sidebar ---------- */
  // A slim rail in the page margin that opens to the section names. Without a margin or a mouse it is a
  // floating button that names the section in view and opens the same list.
  function sidebar() {
    const items = [["how", "Pipeline"], ["why", "Insight"], ["world", "World model"],
      ...SITE.world.map(row => [`world-${row.id}`, row.title, true]), ["play", "Interactive demo"], ["examples", "Examples"]];
    const links = items.map(([id, name, sub]) =>
      el("a", { href: `#${id}`, class: sub ? "sub" : "" }, el("i", { "aria-hidden": "true" }), el("span", { text: name })));
    const list = el("div", { class: "side-list", id: "sideList" }, ...links);
    const name = el("span");
    const button = el("button", { class: "side-now", type: "button", "aria-expanded": "false", "aria-controls": "sideList" });
    button.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h12M2 8h8M2 12h12" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
    button.append(name);
    const side = el("nav", { class: "side", "aria-label": "Sections" }, list, button);
    $("main").before(side);

    const targets = items.map(([id]) => document.getElementById(id));
    let now = -1, asked = false;
    function look() {
      asked = false;
      const line = Math.min(260, innerHeight * .35), end = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      let next = 0;
      targets.forEach((target, i) => {
        links[i].hidden = !target.getClientRects().length;
        if (!links[i].hidden && (end || target.getBoundingClientRect().top <= line)) next = i;
      });
      side.classList.toggle("start", scrollY < innerHeight * .6);
      if (next === now) return;
      now = next;
      links.forEach((link, i) => {
        i === now ? link.setAttribute("aria-current", "true") : link.removeAttribute("aria-current");
        link.classList.toggle("within", items[i][0] === "world" && Boolean(items[now][2]));
      });
      name.textContent = items[now][1];
    }
    const ask = () => { if (!asked) { asked = true; requestAnimationFrame(look); } };
    addEventListener("scroll", ask, { passive: true });
    new ResizeObserver(ask).observe(document.body);

    function open(on) {
      side.classList.toggle("open", on);
      button.setAttribute("aria-expanded", String(on));
    }
    button.addEventListener("click", () => open(!side.classList.contains("open")));
    list.addEventListener("click", event => { if (event.target.closest("a")) open(false); });
    document.addEventListener("pointerdown", event => { if (!side.contains(event.target)) open(false); });
    side.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !side.classList.contains("open")) return;
      open(false);
      button.focus();
    });
    look();

    // Open the rail once per visit, so it explains itself before it folds away.
    try {
      if (sessionStorage.getItem("side")) return;
      sessionStorage.setItem("side", "1");
    } catch (err) { return; }
    side.classList.add("peek");
    setTimeout(() => side.classList.remove("peek"), 2000);
  }

  // The sections get their height after load. Earlier links to the game used #pusht.
  function follow() {
    const id = location.hash === "#pusht" ? "interactive-demo" : location.hash.slice(1);
    const target = id && document.getElementById(id);
    if (target) target.scrollIntoView();
  }
  addEventListener("hashchange", follow);

  Promise.all([fetch("outlines.json?v=47").then(r => r.json()), fetch("cuts.json?v=47").then(r => r.json())])
    .then(([outlines, cuts]) => {
      for (const [id, cut] of Object.entries(cuts)) if (cut.rev) revisions.set(id, cut.rev);
      hero(outlines, cuts);
      why(outlines, cuts);
      world(cuts);
      examples();
      sidebar();
      follow();
    });
})();
