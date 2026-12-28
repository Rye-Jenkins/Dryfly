const test = require("node:test");
const assert = require("node:assert");
const { keysOf, keyOnAir } = require("../src/atem-keys.js");

const state = {
  video: {
    downstreamKeyers: [{ onAir: false }, { onAir: true }],
    mixEffects: [{ upstreamKeyers: [{ onAir: true }, { onAir: false }] }, { upstreamKeyers: [{ onAir: false }] }],
  },
};

test("lists the switcher's keys as its panel names them", () => {
  assert.deepEqual(keysOf(state).map((key) => `${key.id} ${key.name}`), ["dsk:0 DSK 1", "dsk:1 DSK 2", "usk:0:0 M/E 1 Key 1", "usk:0:1 M/E 1 Key 2", "usk:1:0 M/E 2 Key 1"]);
  assert.deepEqual(keysOf({ video: { mixEffects: [{ upstreamKeyers: [{}] }] } }), [{ id: "usk:0:0", name: "Key 1" }]); // one M/E: no M/E in the name
  assert.deepEqual(keysOf(undefined), []);
});

test("says whether the chosen key is on air, or null when there's no such key", () => {
  assert.equal(keyOnAir(state, "dsk:0"), false);
  assert.equal(keyOnAir(state, "dsk:1"), true);
  assert.equal(keyOnAir(state, "usk:0:0"), true);
  assert.equal(keyOnAir(state, "usk:1:0"), false);
  assert.equal(keyOnAir(state, "usk:3:0"), null);
  assert.equal(keyOnAir(state, ""), null);
});
