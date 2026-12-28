const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { webFonts, localize, rewrite, cacheName, downloaded, builtDeck } = require("../src/deck-fonts.js");

const GOOGLE = "https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;600&family=Martian+Mono:wght@400&display=swap";
const HTML = `<link rel="stylesheet" href="${GOOGLE.replace(/&/g, "&amp;")}" />\n<link rel="icon" href="https://example.com/x.png" />\n<script type="module" src="./assets/a.js"></script>`;

test("finds the stylesheets a deck links from the internet, with their families", () => {
  assert.deepEqual(webFonts(HTML), [{ url: GOOGLE, families: ["Instrument Sans", "Martian Mono"] }]);
  assert.deepEqual(webFonts('<link rel="stylesheet" href="./local.css">'), []);
});

test("renames each font file a stylesheet loads to a local one, and leaves anything else", () => {
  const css = `@font-face { src: url(https://fonts.gstatic.com/s/a/v1/x.woff2) format('woff2'); }\n@font-face { src: url("https://cdn.example/b.ttf"); }\n.x { background: url(https://cdn.example/pic.png) }`;
  const { css: local, files } = localize(css);
  assert.deepEqual(files.map((f) => f.name), ["0.woff2", "1.ttf"]);
  assert.match(local, /url\(0\.woff2\)/);
  assert.match(local, /url\(1\.ttf\)/);
  assert.match(local, /url\(https:\/\/cdn\.example\/pic\.png\)/);
});

test("links a downloaded stylesheet from Dryfly's copy, and leaves one not downloaded", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dryfly-fonts-"));
  assert.equal(rewrite(HTML, dir), HTML);
  fs.mkdirSync(path.join(dir, cacheName(GOOGLE)));
  fs.writeFileSync(path.join(dir, cacheName(GOOGLE), "font.css"), "");
  assert.equal(downloaded(GOOGLE, dir), true);
  assert.match(rewrite(HTML, dir), new RegExp(`href="\\./__dryfly-fonts/${cacheName(GOOGLE)}/font\\.css"`));
  assert.match(rewrite(HTML, dir), /href="https:\/\/example\.com\/x\.png"/);
});

test("picking a deck's source page links its build, or says to build it first", () => {
  const deck = fs.mkdtempSync(path.join(os.tmpdir(), "dryfly-source-"));
  const source = path.join(deck, "index.html");
  fs.writeFileSync(source, '<script type="module" src="/src/main.ts"></script>');
  assert.match(builtDeck(source).error, /isn't built yet\. In its folder, run npm run build/);
  fs.mkdirSync(path.join(deck, "dist"));
  fs.writeFileSync(path.join(deck, "dist", "index.html"), '<script type="module" crossorigin src="./assets/index-x.js"></script>');
  assert.deepEqual(builtDeck(source), { file: path.join(deck, "dist", "index.html") });
  assert.deepEqual(builtDeck(path.join(deck, "dist", "index.html")), { file: path.join(deck, "dist", "index.html") });
});
