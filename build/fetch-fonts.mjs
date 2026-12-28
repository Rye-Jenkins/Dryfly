// Downloads every font Dryfly's graphics and stingers use from Google Fonts into fonts/, and writes fonts/fonts.css,
// so shows work with no internet. Run again after updating an engine: node build/fetch-fonts.mjs
// The fonts are under the SIL Open Font License (see fonts/README.md).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";

const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const out = path.join(root, "fonts");

// Overlay50: each theme's own Google Fonts address
globalThis.window = globalThis;
globalThis.document = { createElement: () => ({ getContext: () => ({}) }) };
createRequire(import.meta.url)(path.join(root, "src/overlay50-engine.js"));
const urls = new Set(Object.keys(LTE.THEMES).map((theme) => LTE.fontsUrl(theme)));
// Stinger50: the stylesheet links it shipped with, copied into program.html
for (const [url] of fs.readFileSync(path.join(root, "src/program.html"), "utf8").matchAll(/https:\/\/fonts\.googleapis\.com\/css2\?[^"]+/g)) urls.add(url.replaceAll("&amp;", "&"));
// Fonts added for the operator's own themes and looks, beyond what the engines use
urls.add("https://fonts.googleapis.com/css2?family=Dongle&family=Zilla+Slab:wght@500&family=Libre+Franklin&display=swap");

// A current browser's name, so Google sends woff2
const headers = { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36" };
const KEEP = new Set(["latin", "latin-ext"]); // shortcut: Latin letters only, to keep the app small; add subsets here for other scripts

// Adds to what's bundled, never rebuilds it: some bundled fonts (Stinger50's) no longer have a link here to fetch them from
fs.mkdirSync(out, { recursive: true });
const sameFace = (rule) => rule.replace(/\s*src:[^;]+;/, ""); // family, style, weight and range, without the file
const bundled = fs.existsSync(path.join(out, "fonts.css")) ? [...fs.readFileSync(path.join(out, "fonts.css"), "utf8").matchAll(/@font-face \{[^}]+\}/g)].map(([rule]) => rule) : [];
const have = new Set(bundled.map(sameFace));
const faces = new Map(); // same face → { file address, @font-face rule }
for (const url of urls) {
  const css = await fetch(url, { headers }).then((r) => {
    if (!r.ok) throw new Error(`${r.status} for ${url}`);
    return r.text();
  });
  for (const [, subset, rule] of css.matchAll(/\/\* ([\w-]+) \*\/\s*(@font-face \{[^}]+\})/g)) {
    if (!KEEP.has(subset)) continue;
    const file = rule.match(/url\((https:[^)]+)\)/)[1];
    const key = sameFace(rule); // same family, weight, style and range only once
    if (!have.has(key) && !faces.has(key)) faces.set(key, { file, rule });
  }
}
let css = "/* Made by build/fetch-fonts.mjs: Overlay50 and Stinger50's fonts and a few extra, from Google Fonts. */\n" + bundled.map((rule) => rule + "\n").join("");
for (const { file, rule } of faces.values()) {
  const name = crypto.createHash("sha1").update(file).digest("hex").slice(0, 12) + ".woff2";
  if (!fs.existsSync(path.join(out, name))) fs.writeFileSync(path.join(out, name), Buffer.from(await fetch(file).then((r) => r.arrayBuffer())));
  css += rule.replace(/url\([^)]+\)/, `url(${name})`) + "\n";
}
fs.writeFileSync(path.join(out, "fonts.css"), css);
fs.writeFileSync(path.join(out, "README.md"), "# Fonts\n\nOverlay50 and Stinger50's fonts, downloaded from Google Fonts by `build/fetch-fonts.mjs` so Dryfly works offline. They are free fonts under the SIL Open Font License 1.1 (a few under the Apache License 2.0): https://openfontlicense.org\n");
console.log(`${urls.size} stylesheets, ${faces.size} new font files, ${bundled.length + faces.size} in all`);
