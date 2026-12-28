const test = require("node:test");
const assert = require("node:assert");
const { place, home, pin } = require("../src/place.js");

const positions = [{ id: "p1", name: "Over the lectern", x: 1200, y: 700 }];

test("a graphic at a custom position draws as Left, moved so its left edge and bottom land on X and Y", () => {
  const cfg = { type: "lower", theme: "glass", fields: { name: "Ada", title: "Engineer", align: "p1" } };
  const { cfg: drawn, dx, dy } = place(cfg, positions, 8);
  assert.equal(drawn.fields.align, "left");
  assert.equal(cfg.fields.align, "p1"); // the graphic itself is left alone
  assert.deepEqual([dx, dy], [1200 - 150, 700 - 952]);
});

test("Left, Center, Right and removed positions draw where the engine puts them", () => {
  for (const align of ["left", "center", "right", "gone"]) {
    const cfg = { type: "quote", fields: { align } };
    const placed = place(cfg, positions);
    assert.deepEqual([placed.cfg, placed.dx, placed.dy], [cfg, 0, 0]);
  }
  assert.equal(place({ type: "quote", fields: { align: "p1" } }, undefined).dx, 0);
});

test("each type's own left edge and bottom", () => {
  assert.deepEqual(home("lower", { title: "" }, 8), { x: 150, y: 952 - 54 - 8 });
  assert.deepEqual(home("location", {}, 0), { x: 150, y: 928 });
  assert.deepEqual(home("live", {}, 0), { x: 96, y: 118 });
  assert.deepEqual(home("clock", { label: "", date: "hide" }, 0), { x: 96, y: 134 });
  assert.deepEqual(home("clock", { label: "Newsroom", date: "show" }, 6), { x: 96, y: 180 });
  assert.deepEqual(home("upnext", {}, 0), { x: 150, y: 952 });
});

test("Size grows a graphic from the edge its position pins it to", () => {
  const at = (cfg) => { const { x, y } = place(cfg, positions, 0); return [x, y]; };
  assert.deepEqual(at({ type: "quote", fields: { align: "p1" } }), [1200, 700]);
  assert.deepEqual(at({ type: "quote", fields: { align: "left" } }), [150, 952]);
  assert.deepEqual(at({ type: "quote", fields: { align: "right" } }), [1770, 952]);
  assert.deepEqual(at({ type: "quote", fields: { align: "center" } }), [960, 952]);
  assert.deepEqual(at({ type: "live", fields: { align: "right" } }), [1824, 64]);
  assert.deepEqual(at({ type: "ticker", fields: {} }), [960, 952]);
});

test("a look grows from the side of the stage it sits nearest", () => {
  assert.deepEqual(pin({ x: 96, y: 800, width: 500, height: 184 }), { x: 96, y: 984 });
  assert.deepEqual(pin({ x: 1400, y: 60, width: 400, height: 80 }), { x: 1800, y: 60 });
  assert.deepEqual(pin({ x: 760, y: 900, width: 400, height: 100 }), { x: 960, y: 1000 });
});

test("an image sits at its own size: Full fills the width, others sit on the lower line or a custom position", () => {
  const { imageBox } = require("../src/place.js");
  assert.deepEqual(imageBox("full", 1280, 720, []), { x: 0, y: 0, width: 1920, height: 1080 });
  assert.deepEqual(imageBox("left", 400, 100, []), { x: 150, y: 852, width: 400, height: 100 });
  assert.deepEqual(imageBox("right", 400, 100, []), { x: 1370, y: 852, width: 400, height: 100 });
  assert.deepEqual(imageBox("center", 400, 100, []), { x: 760, y: 852, width: 400, height: 100 });
  assert.deepEqual(imageBox("p1", 400, 100, [{ id: "p1", x: 50, y: 300 }]), { x: 50, y: 200, width: 400, height: 100 });
});

test("a video slides in from just off the side it's nearest, wherever its X and Scale put it", () => {
  const { slideFrom } = require("../src/place.js");
  const box = { x: 150, y: 852, width: 400, height: 100 };
  assert.equal(slideFrom(box), -550);
  assert.equal(slideFrom(box, { x: 1200 }), 1920 - 1350); // moved to the right half: in from the right
  assert.equal(slideFrom(box, { size: 200 }), -475); // 950 px of program, inside a holder at twice the size
});
