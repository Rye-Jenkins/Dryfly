const test = require("node:test");
const assert = require("node:assert");
const { readManifest, defaults, dataOf } = require("../src/ograf.js");
const { take, step, stepped, stepText } = require("../src/show.js");

const manifest = (more = {}) => JSON.stringify({ id: "a", name: "Score", main: "score.mjs", supportsRealTime: true, supportsNonRealTime: false, ...more });
const schema = {
  type: "object",
  properties: {
    late: { type: "string", title: "Second", order: 2 },
    home: { type: "object", title: "Home", properties: { name: { type: "string", default: "Reds" }, points: { type: "integer", default: 3 } }, order: 1 },
    live: { type: "boolean", default: true },
    side: { type: "string", enum: ["l", "r"], gddOptions: { labels: { l: "Left", r: "Right" } } },
    size: { type: "number", enum: [1, 2] },
    colour: { type: "string", gddType: "color-rrggbb", default: "#ff0000" },
    lines: { type: "array", items: { type: "string" }, default: ["a", "b"] },
    table: { type: "array", items: { type: "object", properties: {} }, default: [{ x: 1 }] },
    build: { type: "string", hidden: true, default: "7" },
  },
};

test("a manifest's schema becomes fields, and fields become its data again", () => {
  const ograf = readManifest(manifest({ schema, stepCount: 2 }));
  assert.deepEqual([ograf.name, ograf.main, ograf.steps], ["Score", "score.mjs", 2]);
  assert.deepEqual(ograf.fields.slice(0, 3).map(({ k, label, kind }) => [k, label, kind]), [["home.name", "name", undefined], ["home.points", "points", "num"], ["late", "Second", undefined]]);
  assert.deepEqual(ograf.fields.find(({ k }) => k === "side").opts, [["l", "Left"], ["r", "Right"]]);
  const first = { late: "", home: { name: "Reds", points: 3 }, live: true, side: "l", size: 1, colour: "#ff0000", lines: ["a", "b"], table: [{ x: 1 }], build: "7" };
  assert.deepEqual(dataOf(ograf, defaults(ograf)), first);
  // typed, picked, or from a spreadsheet, where everything is text
  const data = dataOf(ograf, { ...defaults(ograf), "home.points": "12", live: "false", size: "2", lines: "x\n\ny", table: "[{" });
  assert.deepEqual([data.home.points, data.live, data.size, data.lines, data.table], [12, false, 2, ["x", "y"], [{ x: 1 }]]);
  assert.equal("points" in dataOf(ograf, { "home.points": "" }).home, false); // nothing to send, rather than 0
});

test("graphics Dryfly can't play are refused, with the reason", () => {
  assert.throws(() => readManifest("{"), /valid JSON/);
  assert.throws(() => readManifest('{"name":"x"}'), /isn't an OGraf/);
  assert.throws(() => readManifest(manifest({ supportsRealTime: false })), /rendering video files/);
  assert.throws(() => readManifest(manifest({ renderRequirements: [{ accessToPublicInternet: { exact: true } }] })), /internet/);
  assert.deepEqual(readManifest(manifest()).steps, 1);
});

test("steps stay in range, and each take starts at the first", () => {
  const item = { ograf: { steps: 3 }, fields: {}, live: false, at: 2 };
  take(item, 1, {});
  assert.equal(item.at, 0);
  step(item, 1), step(item, 1), step(item, 1);
  assert.deepEqual([item.at, stepText(item)], [2, "Step 3 of 3"]);
  take(item, 2, {}); // taken again while on air: it carries on
  assert.equal(item.at, 2);
  assert.deepEqual([1, 0, 2, -1].map((steps) => stepped({ ograf: { steps } })), [false, false, true, true]);
});
