#!/usr/bin/env node
// Compares the media the page asks for with the media on disk, and adds up what the site weighs.
// It lists files the page needs but cannot find (and exits with 1), files nothing uses, and the size of
// each folder against the 1 GB that GitHub Pages allows for a site.
// Run:   node tools/audit.mjs          add --unused to list every unused file
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const at = file => path.join(root, file);
const LIMIT = 1e9;

// data/site.js sets window.SITE. Read it the way the page does.
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(at("data/site.js"), "utf8"), sandbox);
const SITE = sandbox.window.SITE;
const cuts = JSON.parse(fs.readFileSync(at("data/cuts.json"), "utf8"));
const outlines = JSON.parse(fs.readFileSync(at("data/outlines.json"), "utf8"));

// The same addresses assets/app.js builds.
const need = new Map();
const want = (file, why) => { if (!need.has(file)) need.set(file, why); };
const cut = (id, leaf, why) => want(`media/cut/${id}-${leaf}`, why);
for (const [id] of SITE.films) for (const leaf of [".mp4", "-fast.mp4", ".jpg", "-thumb.jpg"]) want(`media/films/${id}${leaf}`, "walkthrough");
for (const cfg of Object.values(SITE.hero)) {
  for (const leaf of ["first.mp4", "first.jpg", "render.mp4", "draft.jpg", "ours.mp4", "final.jpg", "loop.mp4", "loop.jpg"]) cut(cfg.id, leaf, "teaser");
}
for (const leaf of ["first.jpg", "draft.jpg", "noise.jpg"]) cut(SITE.why.id, leaf, "insight");
const clips = SITE.world.flatMap(row => row.groups ? row.groups.flatMap(group => group.clips) : row.clips);
for (const clip of clips) {
  for (const leaf of ["cmp.mp4", "cmp.jpg", "mini.jpg"]) cut(clip.id, leaf, "comparison");
  if (clip.edit) for (const leaf of ["src.mp4", "src.jpg"]) cut(clip.id, leaf, "comparison input");
}
const card = /property="og:image" content="[^"]*?\/(media\/[^"]+)"/.exec(fs.readFileSync(at("index.html"), "utf8"));
if (card) want(card[1], "link preview");
// world/ plays one folder per world: media/world/<key>-<style>/.
for (const [key, style] of Object.entries(JSON.parse(fs.readFileSync(at("world/replays.json"), "utf8")))) {
  for (const leaf of ["poster.jpg", "film.mp4", "draft.mp4", "draft.jpg", "mini.jpg"]) want(`media/world/${key}-${style}/${leaf}`, "world page");
}

function walk(dir) {
  return fs.readdirSync(at(dir), { withFileTypes: true }).flatMap(entry => {
    const file = `${dir}/${entry.name}`;
    return entry.isDirectory() ? walk(file) : [file];
  });
}
const size = file => fs.statSync(at(file)).size;
const mb = bytes => (bytes / 1e6).toFixed(1).padStart(7) + " MB";

const have = new Set(walk("media"));
const missing = [...need].filter(([file]) => !have.has(file));
const unused = [...have].filter(file => !need.has(file));

// Every case in the data needs its sizes, and a teaser case its outline.
const gaps = [];
for (const clip of clips) if (!cuts[clip.id]?.cmp) gaps.push(`data/cuts.json has no cmp size for ${clip.id}`);
for (const cfg of Object.values(SITE.hero)) {
  if (!cuts[cfg.id]?.stage?.first) gaps.push(`data/cuts.json has no stage timing for ${cfg.id}`);
  if (!outlines[cfg.id]) gaps.push(`data/outlines.json has no outline for ${cfg.id}`);
}
// A world that takes keys is shown in the style world/ plays, and its rule is a line of its rules file.
const replays = JSON.parse(fs.readFileSync(at("world/replays.json"), "utf8"));
for (const clip of SITE.acts.clips) {
  if (replays[clip.id] !== clip.style) gaps.push(`data/site.js shows ${clip.id}-${clip.style}, world/replays.json plays ${clip.id}-${replays[clip.id]}`);
  if (!fs.readFileSync(at(`world/scenes/${clip.id}.rules.js`), "utf8").includes(clip.law[1])) gaps.push(`world/scenes/${clip.id}.rules.js has no line: ${clip.law[1]}`);
}

console.log("Weight by folder");
const folders = new Map();
for (const file of have) {
  const key = file.split("/").slice(0, 2).join("/");
  folders.set(key, (folders.get(key) || 0) + size(file));
}
let total = 0;
for (const dir of fs.readdirSync(root, { withFileTypes: true })) {
  if (dir.name === ".git") continue;
  const bytes = dir.isDirectory() ? walk(dir.name).reduce((sum, file) => sum + size(file), 0) : size(dir.name);
  total += bytes;
}
for (const [key, bytes] of [...folders].sort((a, b) => b[1] - a[1])) console.log(`  ${mb(bytes)}  ${key}/`);
console.log(`  ${mb(total)}  whole site, ${(100 * total / LIMIT).toFixed(0)}% of the GitHub Pages limit of 1 GB`);

const waste = unused.reduce((sum, file) => sum + size(file), 0);
console.log(`\nMedia the page uses: ${need.size} files. On disk: ${have.size}.`);
console.log(`Unused: ${unused.length} files, ${mb(waste).trim()}${unused.length && !process.argv.includes("--unused") ? "  (list them with --unused)" : ""}`);
if (process.argv.includes("--unused")) for (const file of unused.sort()) console.log(`  ${mb(size(file))}  ${file}`);

if (missing.length || gaps.length) {
  console.log(`\nMissing: ${missing.length} files`);
  for (const [file, why] of missing) console.log(`  ${file}  (${why})`);
  for (const gap of gaps) console.log(`  ${gap}`);
  process.exit(1);
}
console.log("Nothing the page needs is missing.");
