const test = require("node:test");
const assert = require("node:assert");
const { createHistory } = require("../src/history.js");

const newShow = () => ({
  theme: { theme: "glass", palette: 0 },
  switcher: { address: "" },
  standby: 0,
  cart: [{ id: "a", title: "Ada", fields: { name: "Ada" }, live: false }, { id: "b", title: "Bug", fields: { tag: "Live" }, live: false, zone: "full" }],
  cues: [{ id: "1", name: "Open", actions: [{ item: "a", do: "take" }], stinger: "s" }],
  stingers: [{ id: "s", name: "Wipe" }],
});
/** A show with a history: edit() records, back() undoes, forward() redoes. */
function desk() {
  const history = createHistory();
  const own = { show: newShow(), history, now: 0 };
  own.edit = (change, wait = 5000) => {
    const before = structuredClone(own.show);
    change(own.show);
    history.record(before, own.show, (own.now += wait));
  };
  const go = (redo) => {
    const found = history.peek(own.show, redo);
    if (found) (own.show = found.show), history.moved(redo);
    return found?.step;
  };
  own.back = () => go(false);
  own.forward = () => go(true);
  return own;
}

test("every edit undoes and redoes in order, and a new edit drops what could be redone", () => {
  const it = desk();
  it.edit((show) => (show.cart[0].fields.name = "Grace"));
  it.edit((show) => (show.cart[0].x = 40));
  it.edit((show) => (show.theme = { theme: "network", palette: 2 }));
  const edited = structuredClone(it.show);
  it.back(), it.back(), it.back();
  assert.deepEqual(it.show, newShow());
  assert.equal(it.back(), undefined);
  it.forward(), it.forward(), it.forward();
  assert.deepEqual(it.show, edited);
  it.back();
  it.edit((show) => (show.cart[0].x = 1));
  assert.equal(it.history.state().redo, null);
});

test("a burst of typing in one field is one step; a pause or another field starts a new one", () => {
  const it = desk();
  for (const name of ["G", "Gr", "Gra"]) it.edit((show) => (show.cart[0].fields.name = name), 100);
  it.edit((show) => (show.cart[1].fields.tag = "On"), 100);
  it.edit((show) => (show.cart[1].fields.tag = "On air"), 3000);
  it.back();
  assert.equal(it.show.cart[1].fields.tag, "On");
  it.back(), it.back();
  assert.deepEqual(it.show, newShow());
});

test("undoing leaves what's on air, and what changed some other way since", () => {
  const it = desk();
  it.edit((show) => (show.cart[0].fields.name = "Grace"));
  Object.assign(it.show.cart[0], { live: true, air: { fields: { name: "Grace" } }, takenAt: 9 }); // taken
  it.show.cart[1].zone = "corner"; // moved by Companion
  it.show.standby = 1;
  it.show.switcher.address = "10.0.0.9";
  it.back();
  const [a, b] = it.show.cart;
  assert.deepEqual([a.fields.name, a.live, a.air.fields.name, b.zone, it.show.standby, it.show.switcher.address], ["Ada", true, "Grace", "corner", 1, "10.0.0.9"]);
});

test("a removed stinger comes back in its place and in its cue; a move goes back", () => {
  const it = desk();
  it.edit((show) => (show.stingers.pop(), (show.cues[0].stinger = null)));
  it.edit((show) => show.cart.reverse());
  assert.deepEqual([it.back().text, it.show.cart.map((item) => item.id)], ["Move graphic", ["a", "b"]]);
  const step = it.back();
  assert.deepEqual([step.text, step.list, step.id], ["Remove Wipe", "stingers", "s"]);
  assert.deepEqual(it.show, newShow());
});

test("names worked out by Dryfly and this Mac's switcher aren't steps", () => {
  const it = desk();
  it.edit((show) => ((show.cart[0].title = "New"), (show.cart[0].stops = [[0, 0]]), (show.switcher.address = "10.0.0.9")));
  assert.deepEqual(it.history.state(), { undo: null, redo: null });
});
