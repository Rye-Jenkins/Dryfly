const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { checkStingers, OPTIONS, SHAPES, MOTIONS } = require("../src/stinger-check.js");

const fonts = ["Oswald", "Barlow Condensed"];
const good = {
  name: "Curtain Call",
  head: "Act Two",
  sub: "After the interval",
  tag: "Live",
  sound: "theatre",
  seconds: 2,
  colors: { bg: "#2a0710", c1: "#7a1a2c", c2: "#d4a73a", c3: "#f5e6c8", text: "#ffffff" },
  fonts: { head: "Oswald", headWeight: 700, sub: "Barlow Condensed", subWeight: 600, upper: true },
  builder: { mode: "stripes", motion: "wipe", dir: "left", edge: "point", layers: 9, tilt: 20, texture: "grain", sparkle: true },
};
const reply = (...stingers) => `Here.\n\n${stingers.map((s) => "```stinger\n" + JSON.stringify(s) + "\n```").join("\n\n")}`;
const check = (...stingers) => checkStingers(reply(...stingers), { fonts, sounds: ["news", "theatre"] });

test("a good stinger passes, cleaned: numbers clamped, unknown keys dropped, length in frames", () => {
  const { stingers } = check(good);
  const [s] = stingers;
  assert.equal(s.custom.layers, 3);
  assert.equal(s.custom.sparkle, undefined);
  assert.equal(s.custom.shape, undefined); // stripes have no shape
  assert.equal(s.frames, Math.round(2 * 59.94));
  assert.equal(s.fonts.fontHead, "Oswald");
  assert.equal(s.sound, "theatre");
});

test("refuses shapes and motions the layout can't use, missing colours, non-hex colours, fonts not here and links", () => {
  assert.match(check({ ...good, builder: { ...good.builder, mode: "grid", shape: "star", motion: "grow" } }).error, /shape "star" can't be used with the grid layout/);
  assert.match(check({ ...good, builder: { ...good.builder, motion: "grow" } }).error, /motion "grow" can't be used with the stripes layout/);
  assert.match(check({ ...good, colors: { ...good.colors, c3: undefined } }).error, /c3 colour is missing/);
  assert.match(check({ ...good, colors: { ...good.colors, bg: "rgba(0,0,0,1)" } }).error, /isn't #rrggbb/);
  assert.match(check({ ...good, fonts: { ...good.fonts, head: "Papyrus" } }).error, /Papyrus isn't on this Mac/);
  assert.match(check({ ...good, head: "https://x.test" }).error, /web address/);
});

test("an unknown sound is left off; up to three options, bad ones skipped with a note", () => {
  assert.equal(check({ ...good, sound: "boom" }).stingers[0].sound, null);
  const { stingers, skipped } = check(good, good, { ...good, builder: { mode: "spiral" } }, good);
  assert.equal(stingers.length, 2);
  assert.match(skipped[0], /^Option 3: its layout "spiral"/);
});

test("its option lists match the engine's", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "src", "stinger50-engine.js"), "utf8").replace("window.Stinger50 = {", "window.Stinger50 = {C_OPTS,");
  const sandbox = { window: {} };
  vm.runInNewContext(source, sandbox);
  const ids = (list) => list.map((option) => option[0]);
  const engine = sandbox.window.Stinger50.C_OPTS;
  for (const key of Object.keys(OPTIONS).filter((k) => k !== "mode")) assert.deepEqual(OPTIONS[key], ids(engine[key]), key);
  for (const mode of ["grid", "single"]) assert.deepEqual(SHAPES[mode], ids(engine.shape[mode]));
  for (const mode of OPTIONS.mode) assert.deepEqual(MOTIONS[mode], ids(engine.motion[mode]));
});
