const test = require("node:test");
const assert = require("node:assert");
const { fill, fieldsOf, controlsOf } = require("../src/template.js");

test("fills fields and escapes what the operator typed", () => {
  assert.equal(fill("<b>{{name}}</b> {{ title }}", { name: "Ada <script>", title: "R&D" }), "<b>Ada &lt;script&gt;</b> R&amp;D");
});

test("leaves unknown fields empty", () => {
  assert.equal(fill("{{missing}}!", {}), "!");
});

test("lists a look's fields once each, in order", () => {
  assert.deepEqual(fieldsOf("{{name}} {{title}} {{name}}"), ["name", "title"]);
});

const LOOK = `<style>.x { --accent: #d83a52; /* @colour Accent */ --rgba: rgba(0,0,0,.5); /* @colour Shade */
  --in: 0.6s; /* @number Entrance time */ --size: 52px; /* @number Name size */ --plain: 3; /* @number Lines */ }</style><div class="x">{{name}}</div>`;

test("lists a look's marked colours and numbers, with their units, leaving out colours a picker can't show", () => {
  assert.deepEqual(controlsOf(LOOK), [
    { k: "--accent", label: "Accent", kind: "colour", def: "#d83a52" },
    { k: "--in", label: "Entrance time (s)", kind: "num", def: 0.6, unit: "s" },
    { k: "--size", label: "Name size (px)", kind: "num", def: 52, unit: "px" },
    { k: "--plain", label: "Lines (number)", kind: "num", def: 3, unit: "" },
  ]);
});

test("fills marked variables with the operator's values, keeping the unit and the look's own for anything else", () => {
  const out = fill(LOOK, { name: "Ada", "--accent": "#00ff00", "--in": 1.2, "--size": "", "--plain": "x" });
  assert.match(out, /--accent: #00ff00; \/\* @colour Accent \*\//);
  assert.match(out, /--in: 1\.2s;/);
  assert.match(out, /--size: 52px;/);
  assert.match(out, /--plain: 3;/);
  assert.match(out, />Ada</);
  // nothing but a colour or a number reaches the CSS
  assert.match(fill(LOOK, { "--accent": "red; } body { background: url(http://x) " }), /--accent: #d83a52;/);
});

const lottie = require("../src/lottie.js");
const lottieLook = () => ({
  w: 1920, h: 1080, ip: 0, op: 120, assets: [{ id: "pre", layers: [{ ty: 5, t: { d: { k: [{ s: { t: "{{tag}}" } }] } } }] }],
  markers: [{ tm: 0, cm: "in", dr: 30 }, { tm: 88, cm: "OUT ", dr: 32 }],
  layers: [{ ty: 5, t: { d: { k: [{ s: { t: "{{name}} · {{title}}" }, t: 0 }, { s: { t: "{{name}}" }, t: 60 }] } } }, { ty: 4 }],
});

test("a Lottie look's fields come from its text layers and precomps, and fill without escaping", () => {
  const data = lottieLook();
  assert.deepEqual(lottie.fieldsOf(data), ["name", "title", "tag"]);
  const filled = lottie.fill(data, { name: "Ada & Co", title: "Two\nlines" });
  assert.deepEqual([filled.layers[0].t.d.k[0].s.t, filled.assets[0].layers[0].t.d.k[0].s.t, data.layers[0].t.d.k[0].s.t], ["Ada & Co · Two\rlines", "", "{{name}} · {{title}}"]);
});

test("a Lottie look plays its in and out markers, or the whole animation, and can't load files", () => {
  assert.deepEqual(lottie.segments(lottieLook()), { in: [0, 30], out: [88, 120] });
  assert.deepEqual(lottie.segments({ ...lottieLook(), markers: [] }), { in: [0, 120], out: null });
  assert.equal(lottie.problem(lottieLook()), null);
  assert.match(lottie.problem({ ...lottieLook(), assets: [{ p: "img.png", u: "images/" }] }), /loads an image/);
  assert.match(lottie.problem({ ...lottieLook(), fonts: { list: [{ fPath: "https://fonts.example/x.css" }] } }), /loads a font/);
  assert.match(lottie.problem({ nope: 1 }), /isn't a Lottie/);
});
