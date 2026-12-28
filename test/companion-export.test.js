const test = require("node:test");
const assert = require("node:assert");
const { companionPage, showList } = require("../src/companion-export.js");

const show = {
  stingers: [{ id: "s1", head: "Breaking" }],
  cues: [{ id: "c1", name: "Open" }],
  cart: Array.from({ length: 9 }, (_, i) => ({ id: `g${i}`, title: `Graphic ${i}`, fields: {} })).concat([{ id: "d1", presentation: "Deck", title: "Deck", fields: {} }]),
  zones: [{ id: "full", name: "Full" }, { id: "corner", name: "Corner" }],
};
const page = companionPage({ show, base: "http://dryfly.local:4849", key: "K" });
const at = (row, col) => page.page.controls[row]?.[col];
const path = (button) => button.steps[0].action_sets.down[0].options.url;

test("a row per kind, eight to a row, each button POSTing its command with the key", () => {
  assert.deepEqual([at(0, 0), at(0, 1), at(0, 2)].map(path), ["/api/go", "/api/stop", "/api/stingers/s1/play"]);
  assert.equal(path(at(1, 0)), "/api/cues/c1/fire");
  assert.equal(at(2, 0).style.text, "Graphic 0");
  assert.equal(path(at(3, 1)), "/api/graphics/d1/toggle"); // the 10th graphic (the deck) carries on to the next row
  assert.deepEqual([at(4, 0), at(4, 1)].map(path), ["/api/graphics/d1/previous", "/api/graphics/d1/next"]);
  assert.deepEqual([at(5, 0), at(5, 1)].map(path), ["/api/slides/full", "/api/slides/corner"]);
  assert.equal(page.page.gridSize.maxRow, 5);
  assert.equal(at(0, 0).steps[0].action_sets.down[0].options.header, '{"Authorization":"Bearer K"}');
  assert.equal(page.instances.dryfly.config.prefix, "http://dryfly.local:4849");
});

test("an empty show still has GO and Clear all", () => {
  const empty = companionPage({ show: {}, base: "http://x:4849", key: "K" });
  assert.deepEqual(Object.keys(empty.page.controls), ["0"]);
  assert.deepEqual(Object.values(empty.page.controls[0]).map((b) => b.style.text), ["GO", "Clear all"]);
});

test("the director page is only TAKE, Clear all and the stingers", () => {
  const director = companionPage({ show, base: "http://x:4849", key: "K", director: true });
  assert.deepEqual(Object.keys(director.page.controls), ["0"]);
  assert.deepEqual(Object.values(director.page.controls[0]).map(path), ["/api/go", "/api/stop", "/api/stingers/s1/play"]);
  assert.equal(director.page.controls[0][0].style.text, "TAKE");
  const [picture] = director.page.controls[0][0].feedbacks;
  assert.deepEqual([picture.type, picture.options.url, picture.options.interval], ["imageFromUrl", "/api/take.png", 1000]);
  assert.equal(picture.options.header, '{"Authorization":"Bearer K"}');
});

test("the show's lists for the Companion module, numbered from 1, named as the buttons are", () => {
  const list = showList({ cart: [{ id: "g1", title: "Lower third" }, { id: "d1", presentation: {}, fields: {} }], cues: [{ id: "c1", name: "Open" }], stingers: [{ id: "s1", head: "Wipe" }], zones: [{ id: "full", name: "Full" }] });
  assert.deepEqual(list.cart, [{ number: 1, id: "g1", name: "Lower third", presentation: false, model: false }, { number: 2, id: "d1", name: "Graphic", presentation: true, model: false }]);
  assert.deepEqual([list.cues[0].name, list.stingers[0].name, list.zones[0].name, list.animations.length], ["Open", "Wipe", "Full", 0]);
});
