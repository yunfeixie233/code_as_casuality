// A fight in a thunderstorm, seen through the fighter's eyes. The rules of the walk, the blow, the creature's fuse
// and the pit it leaves, and the scripted fighter. State in, state out: no rendering and no model call.
// Lengths are metres: x east, y south, up. Heading 0 looks east and grows clockwise.
export const HZ = 60, FPS = 24, FRAMES = 362;
const DT = 1 / HZ, G = 9.81;

export const HERO = { walk: 2.6, turn: 3.2, reach: 3.9, wide: 0.5, swing: 0.46, lands: 0.42, eye: 1.62 };
export const FOE = { walk: 1.9, rush: 3.2, near: 3.1, fuse: 1.7, blows: 2, knock: 7.5, more: 1.5, grip: 10, daze: 0.9, last: 2.1 };
export const PIT = { wide: 2.5, deep: 1.1, rim: 0.32, clods: 26 };
// When lightning comes, in seconds, and how long the sky stays lit.
export const STORM = { bolts: [1.25, 5.15, 13.2], lasts: 0.34 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const chance = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

// How bright the sky is t seconds into the fight: a bolt flares, dips, flares again and dies away.
export function bolt(t) {
  for (const at of STORM.bolts) {
    const k = (t - at) / STORM.lasts;
    if (k >= 0 && k < 1) return k < 0.3 ? 1 : k < 0.5 ? 0.3 : k < 0.75 ? 0.85 : (1 - k) * 3.4;
  }
  return 0;
}

// The ground r metres from where the creature burst: a bowl with a rim of thrown-up earth round it.
export const dug = r => -PIT.deep * Math.max(0, 1 - (r / PIT.wide) ** 2) + PIT.rim * Math.exp(-(((r - PIT.wide) / 0.7) ** 2));

// Whether a creature whose last fuse has burned this far is flashing white: on and off, faster and faster.
export const flashes = fuse => Math.sin(fuse * fuse * 38) > 0.1;

// Where clod k of the blast is t seconds after it: thrown up and out, falling back, lying where it lands. [east, up, south] of the middle of the pit.
export function thrown(k, t) {
  const turn = chance(k) * 6.2832, out = 1.6 + chance(k + 30) * 4.6, up = 5 + chance(k + 60) * 7, air = Math.min(t, 2 * up / G), far = PIT.wide * 0.5 + out * air;
  return { at: [Math.cos(turn) * far, Math.max(0, up * air - G * air * air / 2), Math.sin(turn) * far], down: t >= 2 * up / G };
}

export function start() {
  return { tick: 0, flash: 0, hero: { x: 0, y: 0, h: 0, swing: 0 }, foe: { x: 8.8, y: 0.6, h: Math.PI, hits: 0, fuse: 0, slide: 0, daze: 0, burst: 0 } };
}

export function step(s, act) {
  const { hero, foe } = s, to = Math.atan2(foe.y - hero.y, foe.x - hero.x), far = Math.hypot(foe.x - hero.x, foe.y - hero.y);
  // Rule 1. The fighter keeps their eyes on the creature, or on the place where it stood, turning only so fast, and walks where the keys say from where they look.
  hero.h = wrap(hero.h + clamp(wrap(to - hero.h), -HERO.turn * DT, HERO.turn * DT));
  const ahead = clamp(act.ahead, -1, 1), side = clamp(act.side, -1, 1);
  hero.x += (Math.cos(hero.h) * ahead - Math.sin(hero.h) * side) * HERO.walk * DT;
  hero.y += (Math.sin(hero.h) * ahead + Math.cos(hero.h) * side) * HERO.walk * DT;
  // Rule 2. A swing takes its time, and the next one starts only when it is over.
  const was = hero.swing;
  if (was > 0) hero.swing = was + DT / HERO.swing >= 1 ? 0 : was + DT / HERO.swing;
  else if (act.hit) hero.swing = DT / HERO.swing;
  // Rule 3. The blow lands partway through the swing, on a creature that is within reach, in front, and can still take one.
  const lands = was < HERO.lands && hero.swing >= HERO.lands && !foe.burst && foe.hits < FOE.blows && far < HERO.reach && Math.abs(wrap(to - hero.h)) < HERO.wide;
  if (foe.burst) {
    foe.burst += DT;
  } else if (lands) {
    // Rule 4. A blow that lands puts the fuse out and knocks the creature back, harder each time.
    foe.hits++;
    foe.fuse = 0;
    foe.slide = FOE.knock + FOE.more * (foe.hits - 1);
    foe.daze = FOE.daze;
  } else if (foe.slide > 0) {
    // Rule 5. Knocked back, it slides to a halt.
    foe.x += Math.cos(to) * foe.slide * DT;
    foe.y += Math.sin(to) * foe.slide * DT;
    foe.slide = Math.max(0, foe.slide - FOE.grip * DT);
  } else if (foe.hits >= FOE.blows) {
    // Rule 6. After the last blow it can take, it comes no more. It stands where it stopped and its fuse burns, and nothing puts it out.
    foe.fuse += DT / FOE.last;
  } else if (foe.daze > 0) {
    // Rule 7. After a blow it stands dazed for a moment.
    foe.daze -= DT;
  } else if (far > FOE.near) {
    // Rule 8. It walks straight at the fighter, faster once it has been hit.
    const pace = foe.hits ? FOE.rush : FOE.walk;
    foe.x -= Math.cos(to) * pace * DT;
    foe.y -= Math.sin(to) * pace * DT;
  } else {
    // Rule 9. Within arm's length it stops and its fuse burns.
    foe.fuse += DT / FOE.fuse;
  }
  // Rule 10. A fuse that has burned down bursts the creature. It is gone, and where it stood the ground is a pit.
  if (!foe.burst && foe.fuse >= 1) { foe.fuse = 1; foe.burst = DT; }
  if (!foe.burst) foe.h = wrap(to + Math.PI);
  // Rule 11. The storm keeps its own time.
  s.flash = bolt(s.tick * DT);
  s.tick++;
  return s;
}

// The scripted fighter: sidestep while the creature comes, strike once its fuse is lit, back away from a fuse
// that nothing puts out, and walk up to the pit when the smoke has gone.
export function fighter(s) {
  const { hero, foe } = s, far = Math.hypot(foe.x - hero.x, foe.y - hero.y), still = { ahead: 0, side: 0, hit: 0 };
  if (foe.burst) return foe.burst > 1.4 && far > PIT.wide + 1.9 ? { ...still, ahead: 1 } : still;
  if (foe.hits >= FOE.blows) return !foe.slide && far < 10.5 ? { ...still, ahead: -1 } : still;
  if (foe.fuse > 0.3 && !hero.swing) return { ...still, hit: 1 };
  if (far > 5.2 && !foe.slide) return { ...still, side: foe.hits ? -1 : 1 };
  return still;
}

export const COLUMNS = ["tick", "x", "y", "heading", "foe x", "foe y", "foe heading", "blows", "fuse", "slide", "daze", "burst", "swing", "flash", "ahead", "side", "hit"];

const r = v => Math.round(v * 1000) / 1000;
export const policy = fighter;
export const row = (s, act) => [s.tick, r(s.hero.x), r(s.hero.y), r(s.hero.h), r(s.foe.x), r(s.foe.y), r(s.foe.h), s.foe.hits, r(s.foe.fuse), r(s.foe.slide), r(s.foe.daze), r(s.foe.burst), r(s.hero.swing), r(s.flash), act.ahead, act.side, act.hit];

// The whole scripted fight, logged at the video frame rate.
export function episode() {
  const s = start(), rows = [];
  while (rows.length < FRAMES) {
    const act = policy(s);
    step(s, act);
    if (Math.floor(s.tick * FPS / HZ) !== Math.floor((s.tick - 1) * FPS / HZ)) rows.push(row(s, act));
  }
  return rows;
}

// What happens between two frames of a fight, in words, for the video model's prompt. The creature is the code's,
// so the prompt counts it: what is not named here, the video model adds as it likes.
export function describe(rows, from, to) {
  const part = rows.slice(from, to), first = part[0], last = part[part.length - 1];
  const side = part.reduce((sum, row) => sum + row[15], 0) / part.length, back = part.some(row => row[14] < 0), walks = part.some(row => row[14] > 0);
  const sky = part.some(row => row[13] > 0) ? " A fork of lightning splits the clouds and lights the whole moor white for an instant." : "";
  const one = " Exactly one such creature is in the picture, seen once, with no doubles; there is no other creature and no person on the moor.";
  if (first[11] > 0) {
    return `The smoke drifts away on the wind and the last clods of earth fall back. The creature is gone for good: where it stood there is now a wide, deep crater blasted into the ground, black scorched earth with a rim of thrown-up soil, a few embers glowing in it, steaming in the rain. ${walks ? "The viewer walks forward to the edge of the crater, stops there and looks down into it" : "The viewer stands and looks at the crater"}: for the last second nothing moves but the rain.${sky}`;
  }
  const told = [];
  if (!first[7]) told.push("Out of the rain a towering creature of living rock, taller than a person, comes straight at the viewer across the wet grass with heavy steps: rough, wet, black basalt like cooled lava, split by deep cracks in which molten rock glows orange, with a furnace glow in a hollow of its chest.");
  else if (first[7] < FOE.blows) told.push("The creature charges at the viewer again, faster than before, throwing up spray.");
  if (Math.abs(side) > 0.12) told.push(`The viewer sidesteps to the ${side > 0 ? "right" : "left"}, keeping the creature in the middle of the picture, so the moor behind it slides to the ${side > 0 ? "left" : "right"}.`);
  if (last[7] > first[7]) {
    told.push(`It stops an arm's length away and the glow in its chest flares bright orange. The viewer swings the crystal sword once, from the upper right down to the lower left: the blow lands in a burst of sparks and spray, the glow in its chest dies down, and the creature is knocked ${last[7] >= FOE.blows ? "far back, skidding through the puddles, and stays where it stops, hunched over" : "back several steps, sliding over the wet grass, and stands swaying"}.`);
  }
  if (last[11] > 0) {
    told.push(`The creature does not come again. It stands where it stopped, and its whole body flashes white-hot, on and off, faster and faster, steam pouring off it in the rain${back ? ", while the viewer backs away from it" : ""}. Then it blows itself apart in one huge explosion: a blinding white flash, a rolling orange fireball, and earth and stones thrown high into the air.`);
  }
  return told.join(" ") + sky + one;
}

export const META = {
  key: "strike",
  title: "Strike in the storm",
  lede: "Sidestep, strike and back away. Code holds the blows, the fuse and the pit it leaves; a video model paints the storm.",
  ids: { foe: "red", pit: "green", hand: "blue" },
  // The keys a player would hold: steps ahead, back and to either side, and one key for the blow, shown for as long as the swing lasts.
  keys: row => ({ W: row[14], S: -row[14], A: -row[15], D: row[15], more: [["Hit", row[16] || row[12] > 0 ? 1 : 0]] }),
  readout: row => [["Blows", `${row[7]} of ${FOE.blows}`], ["Fuse", `${Math.round(row[8] * 100)}%`], ["Pit", row[11] > 0 ? "blasted" : "none"]],
};
