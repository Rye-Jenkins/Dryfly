const test = require("node:test");
const assert = require("node:assert");
const { cueRunner, take, clear, fireCue, cueLength, move, themeOf, find, openProject, step, stopAt, stepText, snapshot, mediaPath, removeEntry, standbyAfter } = require("../src/show.js");

const PLAIN = { size: undefined, x: undefined, y: undefined, hold: undefined }; // a graphic with none of these set

const newShow = () => ({
  slides: { position: "full" },
  theme: { theme: "network", palette: 2 },
  cart: [
    { id: "bug", type: "live", fields: { tag: "Live" }, live: false },
    { id: "lower", type: "lower", fields: { name: "Ada" }, live: false, hold: 8 },
    { id: "ticker", type: "ticker", fields: {}, live: true },
  ],
});

test("take copies what goes on air, so later edits wait", () => {
  const show = newShow();
  const item = show.cart[1];
  take(item, 1000, show);
  item.fields.name = "Grace";
  assert.deepEqual([item.live, item.air.fields.name, item.takenAt], [true, "Ada", 1000]);
  clear(item);
  assert.equal(item.live, false);
});

test("a cue takes, clears and moves the slides together", () => {
  const show = newShow();
  const cue = { actions: [{ item: "bug", do: "take" }, { item: "lower", do: "take" }, { item: "ticker", do: "clear" }, { item: "gone", do: "take" }], slides: "corner" };
  fireCue(show, cue, 5);
  assert.deepEqual(show.cart.map((item) => item.live), [true, true, false]);
  assert.equal(show.slides.position, "corner");
});

test("a cue with no slides move leaves the slides alone", () => {
  const show = newShow();
  fireCue(show, { actions: [], slides: null }, 0);
  assert.equal(show.slides.position, "full");
});

test("a cue runs as long as its longest timed graphic", () => {
  const show = newShow();
  assert.equal(cueLength(show, { actions: [{ item: "bug", do: "take" }, { item: "lower", do: "take" }] }), 8);
  assert.equal(cueLength(show, { actions: [{ item: "lower", do: "clear" }] }), 0);
});

test("a graphic follows the show theme unless it forces its own", () => {
  const show = newShow();
  assert.deepEqual(themeOf({ theme: null }, show), { theme: "network", palette: 2 });
  assert.deepEqual(themeOf({ theme: "paper", palette: 1 }, show), { theme: "paper", palette: 1 });
  assert.deepEqual(themeOf({}, { cart: [] }), { theme: "glass", palette: 0 });
  const item = { id: "x", type: "lower", fields: {}, theme: null };
  take(item, 0, show);
  assert.equal(item.air.theme, "network");
});

test("find takes a number, an id or a name", () => {
  const cues = [{ id: "c1", name: "Open" }, { id: "c2", name: "Breaking" }];
  const nameOf = (cue) => cue.name;
  assert.equal(find(cues, "2", nameOf).id, "c2");
  assert.equal(find(cues, "c1", nameOf).name, "Open");
  assert.equal(find(cues, " breaking ", nameOf).id, "c2");
  assert.equal(find(cues, "9", nameOf), undefined);
  assert.equal(find(cues, "nope", nameOf), undefined);
});

test("find takes a slides zone by number, id or name, custom zones included", () => {
  const zones = [{ id: "full", name: "Full" }, { id: "off", name: "Off" }, { id: "gx1", name: "Lectern wide" }];
  const nameOf = (zone) => zone.name;
  assert.equal(find(zones, "3", nameOf).id, "gx1");
  assert.equal(find(zones, "off", nameOf).name, "Off");
  assert.equal(find(zones, "lectern WIDE", nameOf).id, "gx1");
  assert.equal(find(zones, "sideways", nameOf), undefined);
});

test("a cue can move the slides to a custom zone", () => {
  const show = newShow();
  show.slides.animation = "fade"; // left over from a Companion move
  fireCue(show, { actions: [], slides: "gx1" }, 0);
  assert.deepEqual(show.slides, { position: "gx1", animation: null });
  fireCue(show, { actions: [], slides: "corner", animation: "fade" }, 0);
  assert.deepEqual(show.slides, { position: "corner", animation: "fade" });
});

test("move reorders a list", () => {
  assert.deepEqual(move(["a", "b", "c", "d"], 0, 2), ["b", "c", "a", "d"]);
  assert.deepEqual(move(["a", "b", "c", "d"], 3, 0), ["d", "a", "b", "c"]);
});

test("opening a project puts nothing on air and keeps this Mac's output and switcher", () => {
  const current = { ...newShow(), ultrastudio: true, soundOffset: 80, switcher: { address: "10.0.0.9", offset: 12 }, switcherState: "connected", standby: 3 };
  const saved = { ...newShow(), project: "Sunday", ultrastudio: false, soundOffset: 0, switcher: { address: "", offset: 0 }, standby: 2 };
  const opened = openProject(current, saved);
  assert.deepEqual(opened.cart.map((item) => item.live), [false, false, false]);
  assert.deepEqual([opened.project, opened.ultrastudio, opened.soundOffset, opened.switcher.address, opened.switcherState, opened.standby], ["Sunday", true, 80, "10.0.0.9", "connected", 0]);
});

test("a video starts at its head stinger's cut and goes at its tail's, or at once without one", () => {
  const { runVideo } = require("../src/show.js");
  const cuts = { head: 500, tail: 900 };
  const play = (id) => cuts[id] ?? null;
  const item = { id: "v", video: "a.mp4", fields: {}, live: false, duration: 4, holdStart: 1, holdEnd: 2, headStinger: "head", tailStinger: "tail" };
  take(item, 100, {});
  runVideo(item, 110, play);
  assert.deepEqual(item.run, { taken: 100, startAt: 500, playFrom: 1500, endAt: 7500, inStinger: true, outAt: null, outStinger: false });
  runVideo(item, 120, play); // later changes leave it running
  assert.equal(item.run.startAt, 500);
  clear(item);
  runVideo(item, 130, play);
  assert.deepEqual([item.run.outAt, item.run.outStinger], [900, true]);
  const busy = () => { throw new Error("A stinger is already playing."); };
  take(item, 200, {});
  runVideo(item, 210, busy); // can't play its stinger: its way in, now
  assert.deepEqual([item.run.startAt, item.run.inStinger], [210, false]);
});

test("a video loaded to a time starts there once, without its first frame's hold, and ends sooner", () => {
  const { runVideo } = require("../src/show.js");
  const item = { id: "v", video: "a.mp4", fields: {}, live: false, duration: 10, inPoint: 2, holdStart: 1, holdEnd: 2, loadAt: 5 };
  take(item, 0, {});
  runVideo(item, 1000, () => null);
  assert.deepEqual([item.run.playFrom, item.run.endAt, item.loadAt], [-2000, 8000, undefined]); // 3 s into its 8 s play
  take(item, 9000, {});
  runVideo(item, 9000, () => null); // the next Take is from the top again
  assert.deepEqual([item.run.playFrom, item.run.endAt], [10000, 20000]);
});

test("a video ending by itself whose tail stinger can't play stays to its last frame, then goes", () => {
  const { runVideo } = require("../src/show.js");
  const item = { id: "v", video: "a.mp4", fields: {}, live: false, duration: 4, tailStinger: "tail" };
  take(item, 0, {});
  runVideo(item, 0, () => null);
  item.run.ending = true; // the app's end timer, which fires a stinger's cut early
  clear(item);
  runVideo(item, 2800, () => { throw new Error("busy"); });
  assert.deepEqual([item.run.outAt, item.run.outStinger], [4000, false]);
});

test("auto-follow waits for a video's head stinger, holds and play, or its Stay on air if sooner", () => {
  const show = {
    stingers: [{ id: "s", cutAt: 1.5 }],
    cart: [
      { id: "v", video: "a.mp4", duration: 10, holdStart: 1, holdEnd: 2, headStinger: "s", fields: {} },
      { id: "short", video: "b.mp4", duration: 10, hold: 3, fields: {} },
    ],
  };
  assert.equal(cueLength(show, { actions: [{ item: "v", do: "take" }] }), 14.5);
  assert.equal(cueLength(show, { actions: [{ item: "short", do: "take" }] }), 3);
  assert.equal(cueLength(show, { actions: [{ item: "v", do: "clear" }] }), 0);
  show.cart[0].holdUntilCleared = true; // auto-follow moves on once it's on its last frame
  assert.equal(cueLength(show, { actions: [{ item: "v", do: "take" }] }), 12.5);
});

test("a cue skips taking a graphic whose file is missing, and still fires the rest", () => {
  const show = newShow();
  show.cart[0].missing = true;
  fireCue(show, { actions: [{ item: "bug", do: "take" }, { item: "lower", do: "take" }] }, 5);
  assert.deepEqual(show.cart.map((item) => item.live), [false, true, true]);
});

test("a trimmed video plays from its in point to its out point, and its holds and cues count that", () => {
  const { playLength, videoLength } = require("../src/show.js");
  const item = { id: "v", video: "a.mp4", duration: 20, fields: {} };
  assert.equal(playLength(item), 20);
  Object.assign(item, { inPoint: 2.5, outPoint: 12 });
  assert.equal(playLength(item), 9.5);
  item.outPoint = undefined;
  assert.equal(playLength(item), 17.5); // in point only: to the end
  Object.assign(item, { outPoint: 12, holdStart: 1, holdEnd: 2 });
  assert.equal(videoLength(item), 12.5);
  assert.equal(cueLength({ cart: [item] }, { actions: [{ item: "v", do: "take" }] }), 12.5);
});

// A deck's stops: slide 1 with one build, slide 2 that plays its first build by itself, then two more
const deck = () => ({ id: "deck", presentation: "Talk", stops: [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3]], fields: { name: "Talk" }, live: false });

test("a presentation steps through its stops and stops at either end", () => {
  const item = deck();
  assert.equal(stepText(item), "Slide 1, step 1 of 2");
  step(item, -1);
  assert.equal(item.at, 0);
  step(item, 1), step(item, 1);
  assert.deepEqual([item.at, stopAt(item), stepText(item)], [2, [1, 1], "Slide 2, step 1 of 3"]);
  step(item, 5);
  assert.deepEqual([item.at, stepText(item)], [4, "Slide 2, step 3 of 3"]);
  step(item, -1);
  assert.equal(stepText(item), "Slide 2, step 2 of 3");
});

test("a presentation not read yet, or rebuilt shorter, still answers", () => {
  const item = { presentation: "Talk", fields: {} };
  assert.deepEqual([stopAt(item), stepText(item)], [null, "Not read yet"]);
  step(item, 1);
  assert.equal(item.at, 0);
  const shorter = { ...deck(), at: 9 };
  assert.deepEqual(stopAt(shorter), [1, 3]);
});

test("a cue's Next step moves a presentation, and its stop survives opening the project again", () => {
  const show = { ...newShow(), cart: [deck()] };
  fireCue(show, { actions: [{ item: "deck", do: "take" }, { item: "deck", do: "next" }] }, 0);
  assert.deepEqual([show.cart[0].live, show.cart[0].at, show.cart[0].air], [true, 1, { fields: { name: "Talk" }, ...PLAIN }]);
  const opened = openProject({}, show);
  assert.deepEqual([opened.cart[0].live, opened.cart[0].at], [false, 1]);
});

test("a 3D model goes to air with its name and size only; its zones and spin change on air at once", () => {
  const item = { id: "m", model: "knot.glb", path: "/x/knot.glb", zone: "corner", spin: 20, fields: { name: "Knot" } };
  assert.deepEqual(snapshot(item, { theme: { theme: "glass", palette: 0 }, themes: [] }), { fields: { name: "Knot" }, ...PLAIN });
});

test("every kind of graphic goes to air with its X, Y, Scale and Stay on air, and edits to them wait", () => {
  const show = { theme: { theme: "glass", palette: 0 }, themes: [] };
  const kinds = [{ type: "ticker" }, { look: "lower-third" }, { look: "l", lottie: true }, { image: "a.png" }, { video: "a.mp4" }, { presentation: "Talk" }, { model: "a.glb" }];
  for (const kind of kinds) {
    const item = { ...kind, fields: {}, x: -40, y: 25, size: 150, hold: 8 };
    take(item, 0, show);
    Object.assign(item, { x: 5, y: undefined, size: 50, hold: 1 });
    const { x, y, size, hold } = item.air;
    assert.deepEqual([x, y, size, hold], [-40, 25, 150, 8], JSON.stringify(kind));
  }
});

test("removing a graphic or stinger takes it out of the cues using it", () => {
  const take = (item) => ({ item, do: "take" });
  const show = { cart: [{ id: "a" }, { id: "b" }], stingers: [{ id: "w" }], cues: [{ id: "1", actions: [take("a"), take("b")], stinger: "w" }] };
  removeEntry(show, "cart", "a"), removeEntry(show, "stingers", "w");
  assert.deepEqual(show, { cart: [{ id: "b" }], stingers: [], cues: [{ id: "1", actions: [take("b")], stinger: null }] });
});

test("a linked file's address changes when it's relinked, so the new file loads", () => {
  assert.equal(mediaPath({ id: "g1", path: "/a b/\"c\".png" }), "/media/g1?file=%2Fa%20b%2F%22c%22.png");
  assert.equal(mediaPath({ id: "g1", video: "old.mp4" }), "/videos/old.mp4");
});

test("GO takes the loaded graphic first, then fires cues; a refused stinger's cue still fires and continues", () => {
  const show = {
    standby: 0,
    loaded: "a",
    slides: { position: "full" },
    stingers: [{ id: "s1" }],
    cart: ["a", "b", "c", "d"].map((id) => ({ id, type: "live", fields: {}, live: false })),
    cues: [
      { id: "c1", stinger: "s1", next: "continue", actions: [{ item: "b", do: "take" }] },
      { id: "c2", actions: [{ item: "c", do: "take" }] },
    ],
  };
  const takeItem = (item) => {
    if (item.missing) throw new Error("missing");
    take(item, 0, show);
  };
  const playStinger = () => {
    throw new Error("Not connected to the switcher");
  };
  const { go } = cueRunner({ getShow: () => show, later: (_key, _seconds, run) => run(), playStinger, takeItem, changed: () => {} });
  const live = () => show.cart.filter((item) => item.live).map((item) => item.id);

  go();
  assert.deepEqual([live(), show.loaded, show.standby], [["a"], null, 0]); // the cue list stays put
  go();
  assert.deepEqual([live(), show.standby, show.lastCue], [["a", "b", "c"], 2, "c2"]); // c1 fires uncovered and continues to c2

  show.cart[3].missing = true;
  show.loaded = "d";
  assert.throws(() => go(), /missing/);
  assert.equal(show.loaded, "d"); // still loaded, to relink
});

test("the next cue stays next when the list around it changes", () => {
  const list = (ids) => [...ids].map((id) => ({ id }));
  const next = (before, standby, after) => after[standbyAfter(list(before), standby, list(after))] ?? "end";
  assert.equal(next("abcde", 3, "acde"), "d"); // an earlier one removed
  assert.equal(next("abcde", 3, "bcdea"), "d"); // an earlier one moved past it
  assert.equal(next("abcde", 3, "dabce"), "d"); // itself moved
  assert.equal(next("abcde", 3, "abce"), "e"); // itself removed
  assert.equal(next("abcde", 4, "abcd"), "end");
  assert.equal(next("abc", 3, "cab"), "end"); // the list has run
  assert.equal(next("abc", 3, "abcd"), "d"); // one added after it has run
  assert.equal(next("", 0, "a"), "a");
});

test("a removed cue comes back fired or still to fire, as it was", () => {
  const list = (ids) => [...ids].map((id) => ({ id }));
  const back = (before, standby, after, fired) => after[standbyAfter(list(before), standby, list(after), new Map(Object.entries(fired)))] ?? "end";
  assert.equal(back("bc", 0, "abc", { a: true }), "b");
  assert.equal(back("ac", 1, "abc", { b: false }), "b"); // it was next, so it is again
  assert.equal(back("ab", 1, "abc", { c: false }), "b");
  assert.equal(back("ab", 2, "abc", { c: true }), "end"); // the list had run
  assert.equal(back("ab", 2, "abc", { c: false }), "c");
});
