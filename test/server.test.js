const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { startServer } = require("../src/server.js");

test("videos are served in ranges, by file name or a linked graphic's id, never a path", async () => {
  const videos = fs.mkdtempSync(path.join(os.tmpdir(), "dryfly-videos-"));
  fs.writeFileSync(path.join(videos, "clip.mp4"), "0123456789");
  const linked = path.join(videos, "Elsewhere Clip.MOV"); // a file the show links to, where it is
  fs.writeFileSync(linked, "linked");
  const show = { cart: [{ id: "g1", video: "Elsewhere Clip.MOV", path: linked }, { id: "g2", video: "clip.mp4" }] };
  const server = await startServer({ root: path.join(__dirname, ".."), getShow: () => show, getDraft: () => "", images: videos, videos, port: 0 });
  const base = server.programUrl.replace("/program", "");
  try {
    const part = await fetch(`${base}/videos/clip.mp4`, { headers: { Range: "bytes=2-5" } });
    assert.deepEqual([part.status, part.headers.get("content-range"), await part.text()], [206, "bytes 2-5/10", "2345"]);
    const tail = await fetch(`${base}/videos/clip.mp4`, { headers: { Range: "bytes=-3" } });
    assert.equal(await tail.text(), "789");
    const whole = await fetch(`${base}/videos/clip.mp4`);
    assert.deepEqual([whole.status, whole.headers.get("content-type"), await whole.text()], [200, "video/mp4", "0123456789"]);
    assert.equal((await fetch(`${base}/videos/clip.mp4`, { headers: { Range: "bytes=20-" } })).status, 416);
    assert.equal((await fetch(`${base}/videos/..%2Fsecret`)).status, 404);
    assert.equal((await fetch(`${base}/videos/%E0%A4%A`)).status, 404);
    const media = await fetch(`${base}/media/g1`);
    assert.deepEqual([media.status, media.headers.get("content-type"), await media.text()], [200, "video/quicktime", "linked"]);
    assert.equal((await fetch(`${base}/media/g2`)).status, 404); // a copy, not a link
    assert.equal((await fetch(`${base}/media/nope`)).status, 404);
    assert.equal((await fetch(`${base}/media/..%2Fg1`)).status, 404);
  } finally {
    server.close();
  }
});

test("a presentation's folder is served by its key, only inside that folder, sandbox-ready", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "dryfly-deck-"));
  fs.mkdirSync(path.join(folder, "assets"));
  fs.writeFileSync(path.join(folder, "index.html"), "<!doctype html>deck");
  fs.writeFileSync(path.join(folder, "assets", "main.js"), "1");
  fs.writeFileSync(path.join(path.dirname(folder), "dryfly-secret.txt"), "secret");
  const show = { cart: [{ id: "g1", presentation: "Deck", path: path.join(folder, "index.html"), deckKey: "k3y" }] };
  const fonts = fs.mkdtempSync(path.join(os.tmpdir(), "dryfly-deck-fonts-"));
  fs.mkdirSync(path.join(fonts, "0123456789abcdef"));
  fs.writeFileSync(path.join(fonts, "0123456789abcdef", "0.woff2"), "font");
  const server = await startServer({ root: path.join(__dirname, ".."), getShow: () => show, getDraft: () => "", images: folder, videos: folder, fonts, port: 0 });
  const base = server.programUrl.replace("/program", "");
  try {
    const page = await fetch(`${base}/deck/k3y/index.html?output`);
    assert.deepEqual([page.status, page.headers.get("access-control-allow-origin"), await page.text()], [200, "null", "<!doctype html>deck"]);
    assert.match(page.headers.get("content-security-policy"), /default-src 'self'/);
    const script = await fetch(`${base}/deck/k3y/assets/main.js`);
    assert.deepEqual([script.status, script.headers.get("content-type")], [200, "text/javascript"]);
    assert.equal((await fetch(`${base}/deck/k3y/..%2Fdryfly-secret.txt`)).status, 404);
    const font = await fetch(`${base}/deck/k3y/__dryfly-fonts/0123456789abcdef/0.woff2`);
    assert.deepEqual([font.status, font.headers.get("content-type"), font.headers.get("access-control-allow-origin")], [200, "font/woff2", "null"]);
    assert.equal((await fetch(`${base}/deck/k3y/__dryfly-fonts/..%2F..%2Fdryfly-secret.txt`)).status, 404);
    assert.equal((await fetch(`${base}/deck/g1/index.html`)).status, 404); // by key, not id
    assert.equal((await fetch(`${base}/deck/nope/index.html`)).status, 404);
  } finally {
    server.close();
  }
});

test("a program page's picture timing is passed on only when it's well formed", async () => {
  const reports = [];
  const server = await startServer({ root: path.join(__dirname, ".."), getShow: () => ({}), getDraft: () => "", onSync: (r) => reports.push(r), port: 0 });
  const base = server.programUrl.replace("/program", "");
  try {
    const send = (body) => fetch(`${base}/sync`, { method: "POST", body });
    assert.equal((await send(JSON.stringify({ page: "p", id: "v", startAt: 5, picture: -3.5, extra: "dropped" }))).status, 204);
    await send(JSON.stringify({ page: "p", id: "v", startAt: 5, picture: "far" }));
    await send("not json");
    assert.deepEqual(reports, [{ page: "p", id: "v", startAt: 5, picture: -3.5 }]);
  } finally {
    server.close();
  }
});

test("the operator's own looks are served ahead of the bundled ones, by file name only", async () => {
  const looks = fs.mkdtempSync(path.join(os.tmpdir(), "dryfly-looks-"));
  fs.writeFileSync(path.join(looks, "mine.html"), "<p>mine</p>");
  fs.writeFileSync(path.join(looks, "lower-third.html"), "<p>replaced</p>");
  const server = await startServer({ root: path.join(__dirname, ".."), getShow: () => ({}), getDraft: () => "", images: looks, videos: looks, looks, port: 0 });
  const base = server.programUrl.replace("/program", "");
  try {
    assert.equal(await (await fetch(`${base}/looks/mine.html`)).text(), "<p>mine</p>");
    assert.equal(await (await fetch(`${base}/looks/lower-third.html`)).text(), "<p>replaced</p>");
    assert.equal((await fetch(`${base}/looks/lottie-lower-third.json`)).status, 200); // bundled, not replaced
    assert.equal((await fetch(`${base}/looks/..%2Fmine.html`)).status, 404);
  } finally {
    server.close();
  }
});

test("an OGraf graphic's folder is served by its key, with the page that runs it", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "dryfly-ograf-"));
  fs.writeFileSync(path.join(folder, "main.mjs"), "1");
  fs.writeFileSync(path.join(path.dirname(folder), "dryfly-secret.txt"), "secret");
  const show = { cart: [{ id: "g1", ograf: { name: "Score" }, path: path.join(folder, "score.ograf.json"), deckKey: "k3y" }] };
  const server = await startServer({ root: path.join(__dirname, ".."), getShow: () => show, getDraft: () => "", images: folder, videos: folder, fonts: folder, port: 0 });
  const base = `${server.programUrl.replace("/program", "")}/deck/k3y`;
  try {
    const page = await fetch(`${base}/__dryfly-ograf.html`);
    assert.deepEqual([page.status, page.headers.get("content-type")], [200, "text/html"]);
    assert.match(page.headers.get("content-security-policy"), /default-src 'self'/);
    const main = await fetch(`${base}/main.mjs`);
    assert.deepEqual([main.status, main.headers.get("content-type"), main.headers.get("access-control-allow-origin")], [200, "text/javascript", "null"]);
    assert.equal((await fetch(`${base}/..%2Fdryfly-secret.txt`)).status, 404);
  } finally {
    server.close();
  }
});
