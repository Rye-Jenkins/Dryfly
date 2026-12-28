const test = require("node:test");
const assert = require("node:assert");
const { register, copy, remove } = require("../src/themes.js");
const { take, tunedTheme } = require("../src/show.js");

// Overlay50's engine, as far as themes.js uses it
const engine = () => {
  const THEMES = { glass: { name: "Glass", c: { main: "#000", accent: "#0ff" }, pals: [{ n: "Cyan" }, { n: "Violet", c: { accent: "#b18cff" } }], cat: "business" } };
  return { THEMES, CATS: { business: ["glass"] }, palColors: (id, i) => ({ ...THEMES[id].c, ...(THEMES[id].pals?.[i]?.c ?? {}) }) };
};

test("copy takes the theme in the colours picked, and remembers the built-in theme it came from", () => {
  const LTE = engine();
  const mine = copy(LTE, "glass", 1, "t1");
  assert.deepEqual([mine.id, mine.from, mine.name, mine.c.accent, "pals" in mine], ["t1", "glass", "Glass copy", "#b18cff", false]);
  register(LTE, [mine]);
  assert.equal(copy(LTE, "t1", 0, "t2").from, "glass");
});

test("register replaces the show's own themes, and takes them all away when there are none", () => {
  const LTE = engine();
  register(LTE, [copy(LTE, "glass", 0, "t1"), copy(LTE, "glass", 0, "t2")]);
  register(LTE, [{ ...copy(LTE, "glass", 0, "t2"), name: "Ours" }]);
  assert.deepEqual([LTE.CATS.mine, LTE.THEMES.t1, LTE.THEMES.t2.name], [["t2"], undefined, "Ours"]);
  register(LTE, []);
  assert.deepEqual([LTE.CATS.mine, LTE.THEMES.t2, Object.keys(LTE.THEMES)], [undefined, undefined, ["glass"]]);
});

test("remove puts the show and its graphics back on the theme it came from", () => {
  const LTE = engine();
  const show = { theme: { theme: "t1", palette: 0 }, themes: [copy(LTE, "glass", 0, "t1")], cart: [{ id: "a", theme: "t1", palette: 0 }, { id: "b", theme: null }] };
  remove(show, "t1");
  assert.deepEqual([show.themes, show.theme, show.cart[0].theme, show.cart[1].theme], [[], { theme: "glass", palette: 0 }, "glass", null]);
});

test("a graphic taken in a theme of the show's own carries a copy, so editing the theme waits for Update", () => {
  const show = { theme: { theme: "t1", palette: 0 }, themes: [{ id: "t1", name: "Ours", c: { main: "#111" } }] };
  const item = { id: "a", type: "lower", theme: null, fields: {} };
  take(item, 0, show);
  show.themes[0].c.main = "#222";
  assert.deepEqual([item.air.theme, item.air.own.c.main], ["t1", "#111"]);
});

test("a graphic's own sizes, padding, spacing and opacity change a copy of its theme, never the theme itself", () => {
  const THEMES = { t: { name: "T", f: { ds: 0.9, dw: 700 }, c: { main: ["#000000", "#ffffff"], alt: "rgba(10,20,30,0.5)", accent: "#f00" }, pals: [{ n: "A" }, { n: "B", c: { accent: "#0f0" } }] } };
  const parseCol = (s) => (s.startsWith("#") ? [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), 1] : s.match(/[\d.]+/g).map(Number));
  const LTE = { THEMES, parseCol, palColors: (id, i) => ({ ...THEMES[id].c, ...(THEMES[id].pals?.[i]?.c ?? {}) }) };
  assert.equal(tunedTheme(LTE, "t", 0, {}), "t");
  const id = tunedTheme(LTE, "t", 1, { headingSize: 150, padding: 50, tracking: 2, opacity: 40 });
  const copy = LTE.THEMES[id];
  assert.deepEqual([copy.f.ds.toFixed(2), copy.f.bs, copy.pad, copy.track], ["1.35", 1, 0.5, 2]);
  assert.deepEqual(copy.c.main, ["rgba(0,0,0,0.4)", "rgba(255,255,255,0.4)"]);
  assert.deepEqual([copy.c.alt, copy.c.accent], ["rgba(10,20,30,0.4)", "#0f0"]); // in the graphic's colours
  assert.deepEqual([THEMES.t.f.ds, THEMES.t.c.main[0], THEMES.t.pad], [0.9, "#000000", undefined]);
});
