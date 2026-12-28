// Checks the stingers Claude wrote before they can be previewed or saved: each ```stinger block becomes Stinger50's
// Custom Builder settings (src/stinger50-engine.js CDEF and C_OPTS, copied here) with colours the engine can mix, fonts
// this Mac has and text cut to size. Returns { stingers, skipped } when at least one passes, or { error } in plain words.

const OPTIONS = {
  mode: ["stripes", "grid", "single"],
  dir: ["left", "right", "top", "bottom"],
  order: ["lr", "rl", "tb", "bt", "center", "edges", "diag", "clock", "random"],
  exit: ["continue", "retrace"],
  exitOrder: ["same", "reverse"],
  ease: ["smooth", "snappy", "bouncy", "linear", "stepped"],
  edge: ["straight", "round", "point", "wave"],
  coloring: ["solid", "gradient", "alternate", "random"],
  baseFill: ["solid", "vertical", "radial", "diagonal"],
  outline: ["none", "base", "all"],
  texture: ["none", "scan", "grid", "dots", "hatch", "grain"],
};
const SHAPES = { grid: ["rect", "circle", "diamond", "hex", "tri"], single: ["circle", "rect", "diamond", "hex", "oct", "tri", "star", "blob"] };
const MOTIONS = { stripes: ["wipe", "expand", "center"], grid: ["grow", "slide", "flip", "fade", "swirl", "scatter"], single: ["grow"] };
// Numbers: [lowest, highest]; the engine's cFix also clamps layers, lag, stagger, textStyle, copies, gap and zoom
const NUMBERS = {
  density: [0, 1], tilt: [-60, 60], stagger: [0, 0.9], jitter: [0, 1], spin: [-360, 360], layers: [0, 3], lag: [0, 0.3], outlineW: [0, 30],
  shadow: [0, 1], gap: [0, 0.7], round: [0, 1], bend: [0, 1], uneven: [0, 1], zoom: [0, 0.2], copies: [1, 4], ox: [0, 1], oy: [0, 1], textStyle: [0, 10],
};
const BOOLEANS = ["alt", "brick"];
const COLOURS = ["bg", "c1", "c2", "c3", "text"];
const HEX = /^#[0-9a-f]{6}$/i; // the engine mixes colours from hex only
const MAX = 3;
const FPS = 59.94;

function checkOne(given, fonts, sounds) {
  if (!given || typeof given !== "object" || Array.isArray(given)) return { error: "it isn't a stinger's settings." };
  if (/<|url\(|:\/\//i.test(JSON.stringify(given))) return { error: "it has code or a web address in it." };
  const text = (value, max) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const name = text(given.name, 40);
  if (!name) return { error: "it has no name." };

  const b = given.builder ?? {};
  const custom = {};
  if (!OPTIONS.mode.includes(b.mode)) return { error: `its layout "${text(b.mode, 20)}" isn't one of ${OPTIONS.mode.join(", ")}.` };
  custom.mode = b.mode;
  if (b.mode !== "stripes") {
    if (!SHAPES[b.mode].includes(b.shape)) return { error: `its shape "${text(b.shape, 20)}" can't be used with the ${b.mode} layout.` };
    custom.shape = b.shape;
  }
  if (!MOTIONS[b.mode].includes(b.motion)) return { error: `its motion "${text(b.motion, 20)}" can't be used with the ${b.mode} layout.` };
  custom.motion = b.motion;
  for (const [key, allowed] of Object.entries(OPTIONS)) if (key !== "mode" && allowed.includes(b[key])) custom[key] = b[key];
  for (const [key, [low, high]] of Object.entries(NUMBERS)) if (typeof b[key] === "number" && Number.isFinite(b[key])) custom[key] = Math.min(high, Math.max(low, b[key]));
  for (const key of BOOLEANS) if (typeof b[key] === "boolean") custom[key] = b[key];

  const colors = {};
  for (const key of COLOURS) {
    const value = given.colors?.[key];
    if (typeof value !== "string" || !HEX.test(value.trim())) return { error: `its ${key} colour ${value === undefined ? "is missing" : `"${text(value, 30)}" isn't #rrggbb`}.` };
    colors[key] = value.trim().toLowerCase();
  }

  const f = given.fonts ?? {};
  const family = (value) => String(value ?? "").replace(/["']/g, "").trim();
  const weight = (value, fallback) => (Number.isInteger(value) && value >= 100 && value <= 900 ? value : fallback);
  for (const [value, which] of [[f.head, "headline"], [f.sub, "subline"]]) {
    if (!family(value)) return { error: `it has no ${which} font.` };
    if (!fonts.includes(family(value))) return { error: `its font ${family(value)} isn't on this Mac.` };
  }
  const fontSettings = { fontHead: family(f.head), wHead: weight(f.headWeight, 700), fontSub: family(f.sub), wSub: weight(f.subWeight, 500), upper: f.upper === true };

  const seconds = typeof given.seconds === "number" ? Math.min(4, Math.max(1.5, given.seconds)) : 2.5;
  const frames = Math.round(seconds * FPS);
  return {
    stinger: {
      name,
      head: text(given.head, 60),
      sub: text(given.sub, 80),
      tag: text(given.tag, 30),
      custom,
      colors,
      fonts: fontSettings,
      frames,
      sound: sounds.includes(given.sound) ? given.sound : null,
    },
  };
}

/** Every ```stinger block in Claude's reply (up to three), checked against this Mac's fonts and the bundled sounds. */
function checkStingers(reply, { fonts, sounds = [] }) {
  const blocks = [...String(reply).matchAll(/```stinger\s*\n([\s\S]*?)```/g)].map((match) => match[1]).slice(0, MAX);
  if (!blocks.length) return { error: "Claude didn't send back a stinger." };
  const stingers = [];
  const skipped = [];
  blocks.forEach((block, index) => {
    let parsed;
    try {
      parsed = JSON.parse(block);
    } catch {
      return skipped.push(`Option ${index + 1}: its settings aren't readable.`);
    }
    const checked = checkOne(parsed, fonts, sounds);
    if (checked.error) skipped.push(`Option ${index + 1}: ${checked.error}`);
    else stingers.push(checked.stinger);
  });
  if (!stingers.length) return { error: blocks.length === 1 ? skipped[0].replace(/^Option 1: /, "") : `none of its stingers can be used. ${skipped.join(" ")}` };
  return { stingers, skipped };
}

module.exports = { checkStingers, OPTIONS, SHAPES, MOTIONS };
