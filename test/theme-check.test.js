const test = require("node:test");
const assert = require("node:assert");
const { checkThemes } = require("../src/theme-check.js");

const fonts = ["Sora", "Anton", "Barlow"];
const builtIns = ["glass", "network"];
const good = {
  name: "Velvet",
  note: "Burgundy and gold",
  from: "glass",
  f: { d: '"Anton"', dw: 400, b: "Barlow", bw: 500, up: true, ds: 0.95 },
  c: { main: ["#5a0f1e", "#7a1a2c"], mainText: "#ffffff", alt: "rgba(255,255,255,0.9)", altText: "#2a0710", accent: "#d4a73a", accentText: "#1a0c00", sub: "#e8c9cf" },
  shape: "round",
  anim: "rise",
  shadow: true,
  gap: 6,
  sparkles: true,
};
const reply = (...themes) => `Here you go.\n\n${themes.map((t) => "```theme\n" + JSON.stringify(t) + "\n```").join("\n\n")}`;
const check = (...themes) => checkThemes(reply(...themes), { fonts, builtIns });

test("a good theme passes, cleaned: fonts quoted, unknown keys dropped", () => {
  const { themes, skipped } = check(good);
  assert.equal(themes.length, 1);
  assert.deepEqual(skipped, []);
  assert.equal(themes[0].f.b, '"Barlow"');
  assert.deepEqual(themes[0].c.main, ["#5a0f1e", "#7a1a2c"]);
  assert.deepEqual(check({ ...good, c: { ...good.c, accent: ["#7b5cff", "#00d4ff"] } }).themes[0].c.accent, ["#7b5cff", "#00d4ff"]);
  assert.equal(themes[0].sparkles, undefined);
  assert.equal(themes[0].shadow, true);
});

test("three blocks give three themes; a fourth is ignored", () => {
  assert.equal(check(good, good, good, good).themes.length, 3);
});

test("refuses web fonts, bad shapes, missing colours, links and unknown origins, in plain words", () => {
  assert.match(check({ ...good, f: { ...good.f, d: "Comic Sans" } }).error, /Comic Sans isn't on this Mac/);
  assert.match(check({ ...good, shape: "star" }).error, /shape "star"/);
  assert.match(check({ ...good, c: { ...good.c, accent: undefined } }).error, /accent colour is missing/);
  assert.match(check({ ...good, note: "url(https://x.test/a.png)" }).error, /web address/);
  assert.match(check({ ...good, from: "nope" }).error, /isn't one of the built-in themes/);
  assert.match(check({ ...good, c: { ...good.c, sub: "red" } }).error, /sub colour "red"/);
  assert.match(check({ ...good, c: { ...good.c, sub: ["#000000", "#ffffff"] } }).error, /sub colour/); // only main and accent take gradients
});

test("good options pass while bad ones are skipped with a note", () => {
  const { themes, skipped } = check(good, { ...good, anim: "spin" });
  assert.equal(themes.length, 1);
  assert.match(skipped[0], /^Option 2: its animation "spin"/);
});

test("no theme block says so", () => {
  assert.match(checkThemes("Sorry, no.", { fonts, builtIns }).error, /didn't send back a theme/);
});
