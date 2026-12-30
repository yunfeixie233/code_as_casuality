"use strict";
const collection = new URLSearchParams(location.search).has("teasers");
const catalogURL = collection ? "teasers.json?v=15" : "cases.json?v=15";
const main = document.querySelector("main");
const game = document.getElementById("interactive-demo");
if (collection && game) game.hidden = true;
const template = document.querySelector("#gallery");
const carousels = [];
let active = null;
let pending = false;
let saved = new Set();
const galleryBase = new URL("./", location.href);
const mediaCache = "causality-" + galleryBase.pathname + "media";
const supported = "serviceWorker" in navigator && "caches" in window;

async function enableCache() {
  if (!supported) return;
  await navigator.serviceWorker.register("./sw.js", {scope:"./",updateViaCache:"none"});
  navigator.serviceWorker.addEventListener("message", event => {
    if (event.data?.saved) {
      saved = new Set(event.data.saved);
      if (!navigator.onLine) schedule();
    }
  });
  const cache = await caches.open(mediaCache);
  saved = new Set((await cache.keys()).map(key => key.url));
  if (!navigator.serviceWorker.controller) {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise(resolve => navigator.serviceWorker.addEventListener("controllerchange", resolve, {once:true}));
  }
}


function deactivate() {
  if (active) {
    active.video.pause();
    active.video.controls = false;
    active = null;
  }
}
function activate(item) {
  if (!item.canPlay()) return;
  if (active !== item) {
    deactivate();
    active = item;
    item.video.controls = true;
  }
  if (!item.video.hasAttribute("src")) item.load();
  if (!item.userPaused && item.video.paused && !document.hidden) {
    item.video.play().catch(() => {}); // Native controls remain available when autoplay is blocked.
  }
}

// A user who has paused a clip can read the program without scrolling restarting it.
function focusVisible() {
  pending = false;
  if (document.hidden || document.fullscreenElement) return;
  // Keep the gallery paused while the game occupies the main part of the screen.
  if (game && !game.hidden) {
    const box = game.getBoundingClientRect();
    if (Math.min(box.bottom, innerHeight) - Math.max(0, box.top) > .5 * Math.min(box.height, innerHeight)) {
      deactivate();
      return;
    }
  }
  let best = null, score = 0;
  for (const item of carousels) {
    // Resizing can expose the next section while a saved clip is playing.
    if (!item.canPlay()) continue;
    const b = item.video.getBoundingClientRect();
    const height = Math.max(0, Math.min(b.bottom, innerHeight) - Math.max(0, b.top));
    const visible = height / Math.min(innerHeight, b.height);
    if (visible < .18) continue;
    const closeness = 1 - Math.abs(b.top + b.height / 2 - innerHeight / 2) / innerHeight;
    // On tall screens the first and last videos cannot always reach the center.
    const edge = (scrollY <= 1 && item === carousels[0]) ||
      (scrollY + innerHeight >= document.documentElement.scrollHeight - 1 && item === carousels.at(-1));
    const weight = visible + .55 * closeness + (edge ? 1 : 0);
    if (weight > score) {best = item; score = weight;}
  }
  if (best && best !== active) activate(best);
  if (!best) {deactivate();}
}
function schedule() {
  if (!pending) requestAnimationFrame(focusVisible);
  pending = true;
}
function makeCarousel(group) {
  const section = template.content.firstElementChild.cloneNode(true);
  const title = section.querySelector("h2");
  const video = section.querySelector("video");
  const screen = section.querySelector(".screen");
  const choices = section.querySelector(".choices");
  const live = section.querySelector(".sr");
  section.id = group.id;
  title.id = "title-" + group.id;
  section.setAttribute("aria-labelledby", title.id);
  title.textContent = group.title;
  video.muted = true;
  const item = {section, video, userPaused:false, load, select, refresh,
                canPlay:()=>navigator.onLine || saved.has(stream(item.clips[selected])),
                clips:group.clips};
  function url(clip, suffix) {
    const rev = suffix === "-fast.mp4" ? clip.fast : clip.rev;
    return new URL("media/" + clip.id + suffix + "?v=" + rev, galleryBase).href;
  }
  let selected = -1;
  let buttons;
  function makeButton(clip, index) {
    const button = document.createElement("button");
    button.className = "choice";
    button.setAttribute("aria-label", (index + 1) + ". " + clip.title);
    const image = new Image();
    image.alt = "";
    image.src = url(clip, "-thumb.jpg");
    button.append(image);
    button.addEventListener("click", () => select(index));
    return button;
  }
  // Prefer the smaller stream. Older offline visits may have cached only 1080p.
  function stream(clip) {
    const lightweight = clip.fast && url(clip, "-fast.mp4");
    if (lightweight && (navigator.onLine || saved.has(lightweight))) return lightweight;
    return url(clip, ".mp4");
  }
  function refresh(clips) {
    const old = item.clips[selected];
    const restoreFocus = choices.contains(document.activeElement);
    item.clips = clips;
    buttons = clips.map(makeButton);
    choices.replaceChildren(...buttons);
    const index = Math.max(0, clips.findIndex(c => c.id === old?.id));
    // When another thumbnail arrives, keep the current clip playing uninterrupted.
    selected = old && old.id === clips[index].id && old.rev === clips[index].rev && old.fast === clips[index].fast ? index : -1;
    select(index, false);
    if (restoreFocus) buttons[index].focus({preventScroll:true});
  }
  function load() {
    const clip = item.clips[selected];
    if (!item.canPlay()) {
      if (active === item) deactivate();
      video.removeAttribute("src");
      video.load();
      return;
    }
    video.src = stream(clip);
  }
  function select(index, manual = true) {
    const n = buttons.length;
    const next = (index + n) % n;
    const clip = item.clips[next];
    const changed = selected !== next;
    selected = next;
    for (const [i, btn] of buttons.entries()) btn.setAttribute("aria-pressed", String(i === selected));
    video.poster = url(clip, ".jpg");
    video.setAttribute("aria-label", clip.title);
    section.dataset.case = clip.id;
    live.textContent = (selected + 1) + " of " + n + ". " + clip.title;
    if (video.hasAttribute("src") && (changed || video.src !== stream(clip))) {
      load();
      if (active === item) activate(item);
    }
    if (manual) {
      history.replaceState(null, "", "#" + clip.id);
      item.userPaused = false;
      activate(item);
    }
  }
  section.querySelector(".prev").onclick = () => select(selected - 1);
  section.querySelector(".next").onclick = () => select(selected + 1);
  section.addEventListener("keydown", e => {
    if (e.target === video || e.altKey || e.ctrlKey || e.metaKey) return;
    const targets = {ArrowLeft:selected-1,ArrowRight:selected+1,Home:0,End:buttons.length-1};
    if (!Object.hasOwn(targets,e.key)) return;
    e.preventDefault();
    select(targets[e.key]);
    if (choices.contains(e.target)) buttons[selected].focus({preventScroll:true});
  });
  let start;
  screen.addEventListener("touchstart", e => {
    const t = e.touches[0];
    start = e.touches.length === 1 && t.clientY < screen.getBoundingClientRect().bottom - 46 ? t : null;
  }, {passive:true});
  screen.addEventListener("touchend", e => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx)>42 && Math.abs(dx)>1.55*Math.abs(dy)) {
      if (e.cancelable) e.preventDefault();
      select(selected+(dx<0?1:-1));
    }
    start = null;
  }, {passive:false});
  screen.addEventListener("touchcancel", () => { start = null; });
  video.addEventListener("click", () => {
    if (!video.controls) activate(item);
  });
  video.addEventListener("keydown", e => {
    if (!video.controls && ["Enter"," "].includes(e.key)) {
      e.preventDefault();
      activate(item);
    }
  });
  video.addEventListener("play", () => {
    if (video.paused) return;
    if (active !== item) deactivate();
    active = item;
    item.video.controls = true;
    item.userPaused = false;
  });
  video.addEventListener("pause", () => {
    if (active === item && video.paused && !document.hidden && video.readyState >= 2) item.userPaused = true;
  });
  refresh(group.clips);
  return item;
}
function followLink() {
  const id = location.hash.slice(1);
  if (game && !game.hidden && ['interactive-demo', 'pusht'].includes(id)) {
    game.scrollIntoView({block:"center"});
  }
  for (const item of carousels) {
    const index = item.clips.findIndex(clip => clip.id === id);
    if (index < 0) continue;
    item.select(index, false);
    item.video.scrollIntoView({block:"center"});
    item.userPaused = false;
    activate(item);
    break;
  }
  schedule();
}
async function syncCatalog() {
  const response = await fetch(catalogURL, {cache:"no-cache"});
  if (!response.ok) throw Error("Gallery index unavailable");
  const groups = await response.json();
  for (const [i, group] of groups.entries()) {
    const existing = carousels[i];
    if (existing?.section.id !== group.id) {
      const item = makeCarousel(group);
      main.insertBefore(item.section, existing?.section ?? null);
      carousels.splice(i, 0, item);
    } else if (JSON.stringify(existing.clips) !== JSON.stringify(group.clips)) {
      existing.refresh(group.clips);
    }
  }
}
async function poll() {
  try {
    if (!document.hidden) await syncCatalog();
  } catch {
    // Continue playing the current selection if a refresh fails.
  } finally {
    setTimeout(poll, 60000);
  }
}
async function init() {
  const cacheReady = enableCache().catch(() => {});
  await Promise.race([cacheReady, new Promise(resolve => setTimeout(resolve, 2200))]);
  for (const event of ["online","offline"]) addEventListener(event, schedule);
  await syncCatalog();
  setTimeout(poll, 60000);
  await document.fonts.ready;
  followLink();
  for (const event of ["scroll","resize","pageshow","fullscreenchange"]) addEventListener(event,schedule,{passive:true});
  addEventListener("hashchange",followLink);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { deactivate(); }
    else schedule();
  });
}
init().catch(() => {
  const retry = document.createElement("button");
  retry.textContent = "Reload videos";
  retry.onclick = () => location.reload();
  main.replaceChildren(retry);
});
