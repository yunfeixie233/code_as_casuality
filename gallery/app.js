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
    svg.replaceChildren(...shapes.map((shape, i) => {
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", "M" + shape.points.map(([x, y]) => `${(x * size.w).toFixed(1)} ${(y * size.h).toFixed(1)}`).join("L") + "Z");
      path.setAttribute("pathLength", "1");
      path.style.setProperty("--i", i);
      return path;
    }));
  }

  // One label per object name, above the topmost outline of that name.
  function labels(shapes) {
    const groups = new Map();
    for (const shape of shapes) {
      const top = shape.points.reduce((a, b) => (b[1] < a[1] ? b : a));
      const xs = shape.points.map(p => p[0]);
      const entry = groups.get(shape.name) || { n: 0, x0: 1, x1: 0, y: 1 };
      entry.n += 1;
      entry.x0 = Math.min(entry.x0, ...xs);
      entry.x1 = Math.max(entry.x1, ...xs);
      entry.y = Math.min(entry.y, top[1]);
      groups.set(shape.name, entry);
    }
    return [...groups].map(([name, g]) => {
      const tag = el("span", { text: g.n > 1 ? `${name} × ${g.n}` : name });
      tag.style.left = ((g.x0 + g.x1) / 2 * 100).toFixed(2) + "%";
      tag.style.top = Math.max(g.y * 100, 13).toFixed(2) + "%";
      return tag;
    });
  }

  /* ---------- teaser ---------- */
  function hero(outlines, cuts) {
    const root = $("#how"), stage = $("#hzStage"), seg = $("#hzSeg");
    const first = $("#hzFirst"), render = $("#hzRender"), ours = $("#hzOurs");
    const steps = $$("#hzSteps li"), stops = $$("#hzRail li");
    let mode = "gen", picked = false, visible = false, token = { live: false };

    const STOP = Symbol("stop");
    const wait = (ms, tok) => new Promise((res, rej) => setTimeout(() => (tok.live ? res() : rej(STOP)), ms));
    const guard = tok => { if (!tok.live) throw STOP; };

    function playThrough(video, tok) {
      return new Promise((res, rej) => {
        const limit = setTimeout(done, ((video.duration || 3) + 1.5) * 1000);
        function done() {
          clearTimeout(limit);
          video.removeEventListener("ended", done);
          tok.live ? res() : rej(STOP);
        }
        video.addEventListener("ended", done);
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
      const cfg = SITE.hero[mode];
      root.dataset.step = step;
      root.style.setProperty("--s", step);
      stops.forEach((li, i) => {
        li.classList.toggle("done", i <= step);
        $("button", li).setAttribute("aria-current", i === step ? "step" : "false");
      });
      label(step);
    }

    function label(i) {
      $("#hzTag").textContent = SITE.hero[mode].tags[i] || "";
    }

    function write(count) {
      const cfg = SITE.hero[mode];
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
      const cfg = SITE.hero[mode], id = cfg.id, size = cuts[id].stage;
      stage.style.setProperty("--ar", `${size.w}/${size.h}`);
      first.src = cut(id, "first.mp4");
      render.src = cut(id, "render.mp4");
      ours.src = cut(id, "ours.mp4");
      first.poster = cut(id, "first.jpg");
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
      $$("button", seg).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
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
      const cfg = SITE.hero[mode];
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
          mode = mode === "gen" ? "edit" : "gen";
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

    $$("button", seg).forEach(button => button.addEventListener("click", () => {
      picked = true;
      mode = button.dataset.mode;
      load();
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
      if (pair.seen) start(pair);
      else pair.videos.forEach(v => v.pause());
    }
  }, { threshold: 0.25 });

  function world(cuts) {
    $("#worldRows").append(...SITE.world.map(row => {
      const groups = row.groups || [{ name: "", clips: row.clips }];
      const chips = el("div", { class: "wm-chips", role: "group", "aria-label": `${row.title} examples` });
      const lawTitle = el("b"), lawCode = el("code");
      const ask = el("p", { class: "duo-ask" });
      // Both panels read the same file: one shows its left half, the other its right half.
      const sides = [["base", "MiniMax-H3"], ["ours", "Code as Causality"]].map(([side, name]) => {
        const video = el("video", { playsinline: "", preload: "none" });
        video.muted = true;
        video.controls = still;
        const cap = el("p");
        return { video, cap, node: el("figure", { class: `duo-side ${side}` }, el("b", { text: name }), el("div", { class: "tile" }, video), cap) };
      });
      const videos = sides.map(side => side.video);
      const duo = el("div", { class: "duo" }, ask, el("div", { class: "duo-pair" }, ...sides.map(side => side.node)));
      const pair = { videos, seen: false };
      videos[0].addEventListener("ended", () => {
        videos.forEach(v => { v.currentTime = 0; });
        if (pair.seen) start(pair);
      });
      const full = el("button", { class: "btn", type: "button" });
      full.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.6v8.8L10.4 6z" fill="currentColor"/></svg>Watch the walkthrough';
      let current = null;

      function show(clip) {
        current = clip;
        $$("button", chips).forEach(b => b.setAttribute("aria-pressed", String(b.dataset.id === clip.id)));
        ask.textContent = clip.ask;
        lawTitle.textContent = clip.law[0];
        lawCode.textContent = clip.law[1];
        sides[0].cap.textContent = clip.base;
        sides[1].cap.textContent = clip.ours;
        duo.style.setProperty("--ar", `584/${cuts[clip.id].cmp.h}`);
        videos.forEach(video => {
          video.poster = cut(clip.id, "cmp.jpg");
          video.src = cut(clip.id, "cmp.mp4");
        });
        if (pair.seen) start(pair);
      }

      function fill(group) {
        chips.replaceChildren(...group.clips.map(clip => {
          const chip = el("button", { class: "chip", type: "button", "data-id": clip.id, text: clip.chip });
          chip.addEventListener("click", () => show(clip));
          return chip;
        }));
        show(group.clips[0]);
      }

      const head = el("div", { class: "wm-head" }, el("h3", { text: row.title }), el("p", { text: row.text }));
      if (groups.length > 1) {
        const seg = el("div", { class: "fseg sm", role: "group", "aria-label": "Kind of dynamics" });
        seg.append(...groups.map((group, i) => {
          const button = el("button", { type: "button", "aria-pressed": String(i === 0), text: group.name });
          button.addEventListener("click", () => {
            $$("button", seg).forEach(b => b.setAttribute("aria-pressed", String(b === button)));
            fill(group);
          });
          return button;
        }));
        head.append(seg);
      }
      head.append(chips);
      full.addEventListener("click", () => film(current.id));
      fill(groups[0]);
      pairs.set(duo, pair);
      watcher.observe(duo);
      return el("article", { class: "wm", id: `world-${row.id}` }, head, duo,
        el("div", { class: "wm-law" }, el("div", { class: "law" }, lawTitle, lawCode), full));
    }));
  }

  /* ---------- walkthroughs ---------- */
  const titles = new Map(SITE.films);
  const dialog = $("#film"), filmVideo = $("#filmVideo");

  function film(id) {
    filmVideo.poster = `media/${id}.jpg`;
    filmVideo.src = `media/${id}-fast.mp4`;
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

  Promise.all([fetch("outlines.json?v=22").then(r => r.json()), fetch("cuts.json?v=22").then(r => r.json())])
    .then(([outlines, cuts]) => {
      hero(outlines, cuts);
      why(outlines, cuts);
      world(cuts);
      examples();
      follow();
    });
})();
