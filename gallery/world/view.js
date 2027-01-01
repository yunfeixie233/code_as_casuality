// The worlds, one after another: the painted play with the keys that were held, and the rules it follows.
const SCENES = ["push", "drive", "glide", "slice", "ski", "strike"];
const NAMES = { push: "Push", drive: "Drive", glide: "Glide", slice: "Slice", ski: "Ski", strike: "Strike" };
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

const make = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};

// The rule functions as they are written, their comments set apart from their code. A long line wraps under its own indent.
function listing(source) {
  const code = make("code");
  for (const line of source.split("\n")) {
    const at = line.indexOf("//"), row = make("span", { className: "l" });
    row.style.setProperty("--in", line.length - line.trimStart().length);
    row.append(at < 0 ? line.trimStart() || " " : line.slice(0, at).trimStart(), ...(at < 0 ? [] : [make("span", { className: "c", textContent: line.slice(at) })]));
    code.append(row);
  }
  return make("pre", { tabIndex: 0 }, code);
}

function world(key, style, rules) {
  const media = `../media/world/${key}-${style}/`;
  const film = make("video", { muted: true, loop: true, playsInline: true, preload: "none", poster: `${media}poster.jpg`, src: `${media}film.mp4`, controls: still });
  film.setAttribute("aria-label", `${rules.META.title}: the play as the video model painted it, with the keys that were held`);
  const pick = ["Painted", "Code draft"].map((text, i) => make("button", { type: "button", textContent: text, ariaPressed: String(!i) }));
  pick.forEach((button, i) => button.addEventListener("click", () => {
    if (button.ariaPressed === "true") return;
    pick.forEach(other => (other.ariaPressed = String(other === button)));
    // Both films are the same play, so the other one goes on from the same moment.
    const at = film.currentTime, playing = !film.paused;
    film.src = `${media}${i ? "draft" : "film"}.mp4`;
    film.addEventListener("loadedmetadata", () => { film.currentTime = at; if (playing) film.play().catch(() => {}); }, { once: true });
    film.load();
  }));
  if (!still) film.addEventListener("click", () => (film.paused ? film.play().catch(() => {}) : film.pause()));
  const file = `scenes/${key}.rules.js`;
  return make("section", { className: "wd-world", id: key },
    make("h2", { className: "hl-head", textContent: rules.META.title }),
    make("p", { className: "lede", textContent: rules.META.lede }),
    make("div", { className: "wd-row" },
      make("div", { className: "wd-view tile" }, film, make("div", { className: "fseg sm wd-src", role: "group", ariaLabel: "Picture" }, ...pick)),
      make("figure", { className: "wd-code" }, make("figcaption", {}, make("a", { href: file, textContent: `${key}.rules.js` })), listing((rules.RULES || [rules.step]).map(rule => rule.toString()).join("\n\n")))));
}

const styles = await (await fetch("replays.json")).json(), home = document.querySelector("#worlds"), jump = document.querySelector("#jump");
const shown = SCENES.filter(key => typeof styles[key] === "string");
const all = await Promise.all(shown.map(key => import(`./scenes/${key}.rules.js`)));
shown.forEach((key, i) => {
  home.append(world(key, styles[key], all[i]));
  jump.append(make("a", { className: "pill", href: `#${key}`, textContent: NAMES[key] }));
});
if (!shown.length) home.append(make("p", { className: "lede", textContent: "No world has been painted yet." }));

// A film plays while most of it is on screen.
if (!still) {
  const watch = new IntersectionObserver(entries => {
    for (const { target, intersectionRatio } of entries) intersectionRatio > 0.6 ? target.play().catch(() => {}) : target.pause();
  }, { threshold: [0, 0.6] });
  document.querySelectorAll(".wd-view video").forEach(film => watch.observe(film));
}
// An old link names its world in the query.
const asked = new URLSearchParams(location.search).get("scene") || location.hash.slice(1);
if (asked) document.getElementById(asked)?.scrollIntoView();
