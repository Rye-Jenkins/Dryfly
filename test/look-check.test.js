const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { checkLook } = require("../src/look-check.js");

const good = '<style>.x { animation: x-in 1s both; background: url("data:image/png;base64,AA"); }</style>\n<div class="x"><b>{{name}}</b><br><img src="data:image/png;base64,AA"></div>';

test("passes a look with styles and one root element", () => {
  assert.equal(checkLook(good).html, `${good}\n`);
});

test("passes the bundled lower third", () => {
  assert.ok(checkLook(fs.readFileSync(path.join(__dirname, "..", "looks", "lower-third.html"), "utf8")).html);
});

test("takes the look out of a Markdown fence", () => {
  assert.equal(checkLook("Here you go:\n```html\n<div>{{name}}</div>\n```\nEnjoy").html, "<div>{{name}}</div>\n");
});

test("refuses scripts, code in attributes and anything loaded from outside", () => {
  for (const bad of [
    "<div><script>alert(1)</script></div>",
    '<div onclick="x()">{{name}}</div>',
    '<div><a href="javascript:x()">x</a></div>',
    '<div><img src="https://example.com/a.png"></div>',
    '<div><img src="logo.png"></div>',
    '<style>@import "https://fonts.example/x.css";</style><div></div>',
    "<style>.x { background: url(https://example.com/a.png) }</style><div class=x></div>",
    "<style>.x { background: url(//example.com/a.png) }</style><div class=x></div>",
    '<div><iframe src="data:text/html,x"></iframe></div>',
    "<div>see https://example.com</div>",
  ]) assert.ok(checkLook(bad).error, bad);
});

test("needs exactly one root element and matching tags", () => {
  assert.match(checkLook("<div></div><div></div>").error, /one main element/);
  assert.match(checkLook("<style>.x{}</style>").error, /has 0/);
  assert.match(checkLook("Sure! <div></div>").error, /text outside/);
  assert.match(checkLook("<div><span></div>").error, /match up/);
  assert.match(checkLook("").error, /didn't send/);
});
