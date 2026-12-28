// Checks the themes Claude wrote before they can be previewed or saved: each ```theme block in its reply becomes a clean
// Overlay50 theme (src/overlay50-engine.js) with only the settings the engine knows, fonts this Mac has, and nothing that
// could load from outside. Returns { themes, skipped } when at least one passes, or { error } in plain words.

const SHAPES = ["square", "slant", "round", "tab", "pill", "glass", "pixel"];
const ANIMS = ["wipe", "fade", "slide", "rise", "pop", "steps", "flip"];
const COLOURS = ["main", "mainText", "alt", "altText", "accent", "accentText", "sub"];
const EXTRA_COLOURS = ["stroke", "inset", "lead", "glow"];
const FLAGS = ["stripe", "shadow", "edge", "rule"];
const GRADIENTS = ["main", "accent"]; // the colours the engine draws as a two-colour gradient when given a pair
const COLOUR = /^(#[0-9a-f]{6}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\))$/i;
const MAX = 3;

function checkOne(theme, fonts, builtIns) {
  if (!theme || typeof theme !== "object" || Array.isArray(theme)) return { error: "it isn't a theme's settings." };
  if (/<|url\(|:\/\//i.test(JSON.stringify(theme))) return { error: "it has code or a web address in it." };
  const text = (value, max) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const number = (value, min, max) => (typeof value === "number" && value >= min && value <= max ? value : undefined);

  const name = text(theme.name, 40);
  if (!name) return { error: "it has no name." };
  if (!builtIns.includes(theme.from)) return { error: `it says it comes from "${theme.from}", which isn't one of the built-in themes.` };

  const f = theme.f ?? {};
  const font = (value, which) => {
    const family = String(value ?? "").replace(/["']/g, "").trim();
    if (!family) return { error: `it has no ${which} font.` };
    if (!fonts.includes(family)) return { error: `its font ${family} isn't on this Mac.` };
    return { family: `"${family}"` };
  };
  const display = font(f.d, "display");
  if (display.error) return display;
  const body = font(f.b, "body");
  if (body.error) return body;
  const weight = (value) => (Number.isInteger(value) && value >= 100 && value <= 900 ? value : undefined);
  const fontSettings = { d: display.family, dw: weight(f.dw) ?? 700, b: body.family, bw: weight(f.bw) ?? 500, up: f.up === true };
  if (number(f.ds, 0.7, 1.3) !== undefined) fontSettings.ds = f.ds;
  if (number(f.bs, 0.8, 1.4) !== undefined) fontSettings.bs = f.bs;

  const given = theme.c ?? {};
  const c = {};
  const colour = (value) => typeof value === "string" && COLOUR.test(value.trim());
  for (const key of [...COLOURS, ...EXTRA_COLOURS]) {
    const value = given[key];
    if (value === undefined) {
      if (COLOURS.includes(key)) return { error: `its ${key} colour is missing.` };
      continue;
    }
    if (GRADIENTS.includes(key) && Array.isArray(value) && value.length === 2 && value.every(colour)) c[key] = value.map((v) => v.trim());
    else if (key === "alt" && value === "none") c.alt = "none";
    else if (colour(value)) c[key] = value.trim();
    else return { error: `its ${key} colour "${text(value, 30)}" isn't a colour Dryfly can use (#rrggbb or rgba()).` };
  }

  if (!SHAPES.includes(theme.shape)) return { error: `its shape "${text(theme.shape, 20)}" isn't one of ${SHAPES.join(", ")}.` };
  if (!ANIMS.includes(theme.anim)) return { error: `its animation "${text(theme.anim, 20)}" isn't one of ${ANIMS.join(", ")}.` };

  const clean = { name, note: text(theme.note, 80), from: theme.from, f: fontSettings, c, shape: theme.shape, anim: theme.anim };
  for (const flag of FLAGS) if (theme[flag] === true) clean[flag] = true;
  if (number(theme.gap, 0, 24) !== undefined) clean.gap = theme.gap;
  return { theme: clean };
}

/** Every ```theme block in Claude's reply (up to three), checked against this Mac's fonts and the built-in theme ids. */
function checkThemes(reply, { fonts, builtIns }) {
  const blocks = [...String(reply).matchAll(/```theme\s*\n([\s\S]*?)```/g)].map((match) => match[1]).slice(0, MAX);
  if (!blocks.length) return { error: "Claude didn't send back a theme." };
  const themes = [];
  const skipped = [];
  blocks.forEach((block, index) => {
    let parsed;
    try {
      parsed = JSON.parse(block);
    } catch {
      return skipped.push(`Option ${index + 1}: its settings aren't readable.`);
    }
    const checked = checkOne(parsed, fonts, builtIns);
    if (checked.error) skipped.push(`Option ${index + 1}: ${checked.error}`);
    else themes.push(checked.theme);
  });
  if (!themes.length) return { error: blocks.length === 1 ? skipped[0].replace(/^Option 1: /, "") : `none of its themes can be used. ${skipped.join(" ")}` };
  return { themes, skipped };
}

module.exports = { checkThemes, SHAPES, ANIMS };
