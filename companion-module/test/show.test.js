import test from "node:test";
import assert from "node:assert";
import { actionDefinitions, baseUrl, feedbackDefinitions, presetDefinitions, takeLook, variableValues } from "../src/show.js";

const show = {
  cart: [{ number: 1, id: "g1", name: "Lower third", presentation: false }, { number: 2, id: "d1", name: "Deck", presentation: true }],
  cues: [{ number: 1, id: "c1", name: "Open" }],
  stingers: [{ number: 1, id: "s 1", name: "Wipe" }],
  zones: [{ number: 1, id: "full", name: "Full" }, { number: 2, id: "corner", name: "Corner" }],
  animations: [{ number: 1, id: "fade", name: "Fade" }],
};
const status = { onAir: [{ id: "g1", name: "Lower third" }], next: { number: 1, id: "c1", name: "Open" }, loaded: { number: 2, id: "d1", name: "Deck" }, slides: "corner", zone: { name: "Corner" } };

test("dropdowns list the show by number and name, and actions POST Dryfly's commands", async () => {
  const sent = [];
  const actions = actionDefinitions(show, (path) => sent.push(path));
  assert.deepEqual(actions.graphic.options[0].choices, [{ id: "g1", label: "1. Lower third" }, { id: "d1", label: "2. Deck" }]);
  assert.deepEqual(actions.presentation.options[0].choices, [{ id: "d1", label: "2. Deck" }]);
  assert.deepEqual(actions.slides.options[1].choices.map((c) => c.id), ["", "fade"]);
  actions.go.callback({ options: {} });
  actions.graphic.callback({ options: { graphic: "g1", do: "load" } });
  actions.cue.callback({ options: { cue: "c1", do: "next" } });
  actions.stinger.callback({ options: { stinger: "s 1" } });
  actions.slides.callback({ options: { zone: "corner", animation: "" } });
  actions.slides.callback({ options: { zone: "corner", animation: "fade" } });
  actions.presentation.callback({ options: { graphic: "d1", do: "previous" } });
  assert.deepEqual(sent, ["/api/go", "/api/graphics/g1/load", "/api/cues/c1/next", "/api/stingers/s%201/play", "/api/slides/corner", "/api/slides/corner?animation=fade", "/api/graphics/d1/previous"]);
});

test("an empty show still makes valid actions and presets", () => {
  const empty = { cart: [], cues: [], stingers: [], zones: [], animations: [] };
  assert.equal(actionDefinitions(empty, () => {}).graphic.options[0].default, "");
  const [sections] = presetDefinitions(empty);
  assert.deepEqual(sections.map((s) => s.id), ["show"]);
});

test("feedbacks read the status, and stay off while not connected", () => {
  let current = status;
  const feedbacks = feedbackDefinitions(show, () => current);
  assert.equal(feedbacks.onAir.callback({ options: { graphic: "g1" } }), true);
  assert.equal(feedbacks.onAir.callback({ options: { graphic: "d1" } }), false);
  assert.equal(feedbacks.loaded.callback({ options: { graphic: "" } }), true);
  assert.equal(feedbacks.loaded.callback({ options: { graphic: "g1" } }), false);
  assert.equal(feedbacks.cueNext.callback({ options: { cue: "c1" } }), true);
  assert.equal(feedbacks.slidesZone.callback({ options: { zone: "corner" } }), true);
  current = null;
  assert.equal(feedbacks.onAir.callback({ options: { graphic: "g1" } }), false);
  assert.deepEqual(feedbacks.take.callback({}), {});
});

test("TAKE shows the loaded graphic, else the next cue, else nothing", () => {
  assert.match(takeLook(status).text, /LOADED\\nDeck/);
  assert.match(takeLook({ ...status, loaded: null }).text, /CUE 1\\nOpen/);
  assert.match(takeLook({}).text, /Nothing next/);
});

test("variables and presets", () => {
  assert.deepEqual(variableValues(status), { loaded: "Deck", next_cue: "Open", next_cue_number: 1, slides_zone: "Corner", on_air: "Lower third" });
  assert.equal(variableValues(null).loaded, "");
  const [sections, presets] = presetDefinitions(show);
  assert.deepEqual(sections.map((s) => s.id), ["show", "graphics", "load", "cues", "stingers", "zones", "presentations"]);
  assert.deepEqual(presets.take.steps[0].down, [{ actionId: "go", options: {} }]);
  assert.equal(presets.take.feedbacks[0].feedbackId, "take");
  assert.deepEqual(presets.graphic_g1.steps[0].down[0].options, { graphic: "g1", do: "toggle" });
  for (const section of sections) for (const key of section.definitions) assert.ok(presets[key], key);
});

test("the address can be typed bare or pasted as a URL", () => {
  assert.equal(baseUrl("192.168.2.61", 4849), "http://192.168.2.61:4849");
  assert.equal(baseUrl(" 192.168.2.61 ", 4849), "http://192.168.2.61:4849");
  assert.equal(baseUrl("http://192.168.2.61:4849/", 4849), "http://192.168.2.61:4849");
  assert.equal(baseUrl("192.168.2.61:5000", 4849), "http://192.168.2.61:5000");
  assert.equal(baseUrl("graphics.local", undefined), "http://graphics.local:4849");
  assert.equal(baseUrl("fe80::1", 4849), "http://[fe80::1]:4849");
  assert.equal(baseUrl("not an address", 4849), null);
});
