const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const deckFonts = require("./deck-fonts");

// OBS and the UltraStudio window read the program here. DRYFLY_PORT moves it, for a second copy on a development Mac
const PORT = Number(process.env.DRYFLY_PORT) || 4848;
const TYPES = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".mp4": "video/mp4", ".m4v": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".json": "application/json",
  ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf", ".gif": "image/gif", ".webp": "image/webp", ".mp3": "audio/mpeg", ".glb": "model/gltf-binary", ".wav": "audio/wav",
};
// A presentation's or OGraf graphic's files: it runs in a sandboxed frame (an opaque "null" origin), so its module scripts need CORS for
// that origin, and it may load nothing from outside its own folder, so a deck on air never reaches the internet
const DECK_HEADERS = { "Access-Control-Allow-Origin": "null", "Content-Security-Policy": "default-src 'self' 'unsafe-inline' data: blob:" };

/** Sends a file in pieces, honouring a Range request, so a video can start partway through without loading it all. */
function sendMedia(request, response, file, extra = {}) {
  fs.stat(file, (error, stats) => {
    if (error || !stats.isFile()) return void response.writeHead(404).end();
    const headers = { "Content-Type": TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream", "Cache-Control": "no-store", "Accept-Ranges": "bytes", ...extra };
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? "");
    let [start, end] = [0, stats.size - 1];
    if (range && (range[1] || range[2])) {
      [start, end] = range[1] ? [Number(range[1]), range[2] ? Math.min(Number(range[2]), end) : end] : [Math.max(0, stats.size - Number(range[2])), end];
      if (start > end) return void response.writeHead(416, { "Content-Range": `bytes */${stats.size}` }).end();
      response.writeHead(206, { ...headers, "Content-Range": `bytes ${start}-${end}/${stats.size}`, "Content-Length": end - start + 1 });
    } else response.writeHead(200, { ...headers, "Content-Length": stats.size });
    if (request.method === "HEAD" || stats.size === 0) return void response.end();
    fs.createReadStream(file, { start, end }).pipe(response);
  });
}
// Only these folders are served: the app's pages, the looks and the bundled fonts
const SERVED = ["src", "looks", "fonts", "node_modules/lottie-web/build/player", "node_modules/three/build", "node_modules/three/examples/jsm"];

/**
 * Serves the program page (what goes to air) on this Mac only, for OBS or any output, and pushes every change
 * to the show to the pages that are open, as server-sent events.
 */
function startServer({ root, getShow, getDraft, images, videos, fonts, looks, onSync = () => {}, port = PORT }) {
  const listeners = new Set();

  const server = http.createServer((request, response) => {
    const url = new URL(request.url, "http://localhost");
    if (url.pathname === "/events") {
      response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
      response.write(`data: ${JSON.stringify(getShow())}\n\n`);
      listeners.add(response);
      request.on("close", () => listeners.delete(response));
      return;
    }
    // A program page saying how far a video's picture is from where the clock says it should be (program.js)
    if (url.pathname === "/sync" && request.method === "POST") {
      let body = "";
      request.on("data", (chunk) => body.length < 1000 && (body += chunk));
      request.on("end", () => {
        try {
          const { page, id, startAt, picture } = JSON.parse(body);
          if ([page, id].every((v) => typeof v === "string") && [startAt, picture].every(Number.isFinite)) onSync({ page, id, startAt, picture });
        } catch {}
        response.writeHead(204).end();
      });
      return;
    }
    // The look Claude is designing, for the control window's preview (src/draft.html)
    if (url.pathname === "/draft-look") return void response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }).end(getDraft());
    // A linked image or video, by its graphic's or video stinger's id: only files the show links to, never a path from the address
    const linked = /^\/media\/([\w-]+)$/.exec(url.pathname);
    if (linked) {
      const item = [...(getShow().cart ?? []), ...(getShow().stingers ?? [])].find((entry) => entry.id === linked[1]);
      const file = item?.path ?? item?.videoFile;
      if (!file) return void response.writeHead(404).end();
      return sendMedia(request, response, file);
    }
    // A presentation's built folder, or an OGraf graphic's, by its secret key, so no other web page can guess its address: only a folder the
    // show links to, and only files inside it
    const deck = /^\/deck\/([\w-]+)\/(.*)$/.exec(url.pathname);
    if (deck) {
      const item = (getShow().cart ?? []).find((entry) => (entry.presentation || entry.ograf) && entry.deckKey === deck[1]);
      let rest = "";
      try {
        rest = decodeURIComponent(deck[2]);
      } catch {}
      if (!item?.path) return void response.writeHead(404).end();
      const folder = path.dirname(item.path);
      // The page an OGraf graphic runs in, served as if in the graphic's own folder, so its files load beside it
      if (item.ograf && rest === "__dryfly-ograf.html") return sendMedia(request, response, path.join(root, "src", "ograf.html"), DECK_HEADERS);
      // Fonts Dryfly downloaded for decks (src/deck-fonts.js), served as if in the deck's own folder
      const font = new RegExp(`^${deckFonts.SERVED}/([0-9a-f]{16}/[\\w-]+\\.(?:css|woff2|woff|ttf|otf))$`).exec(rest);
      if (font && fonts) return sendMedia(request, response, path.join(fonts, font[1]), DECK_HEADERS);
      if (item.presentation && (rest === "" || rest === "index.html") && fonts) {
        return fs.readFile(item.path, "utf8", (error, html) => {
          if (error) return void response.writeHead(404).end();
          response.writeHead(200, { "Content-Type": "text/html", "Cache-Control": "no-store", ...DECK_HEADERS }).end(deckFonts.rewrite(html, fonts));
        });
      }
      const file = path.normalize(path.join(folder, rest || "index.html"));
      if (!file.startsWith(folder + path.sep)) return void response.writeHead(404).end();
      return sendMedia(request, response, file, DECK_HEADERS);
    }
    // Images and videos copied in before linking, from the app's data folder; only a file name, never a path
    const media = /^\/(images|videos)\/([^/]+)$/.exec(url.pathname);
    if (media) {
      let name = "";
      try {
        name = decodeURIComponent(media[2]);
      } catch {}
      if (!/^[\w.-]+$/.test(name) || name.startsWith(".")) return void response.writeHead(404).end();
      return sendMedia(request, response, path.join(media[1] === "images" ? images : videos, name));
    }
    // The operator's own looks (saved from Design with Claude) live in the data folder, ahead of the bundled ones
    const own = /^\/looks\/([^/]+)$/.exec(url.pathname);
    if (own && looks) {
      let name = "";
      try {
        name = decodeURIComponent(own[1]);
      } catch {}
      const file = path.join(looks, name);
      if (/^[\w .-]+\.(html|json)$/.test(name) && !name.startsWith(".") && fs.existsSync(file)) return sendMedia(request, response, file);
    }
    const wanted = url.pathname === "/" || url.pathname === "/program" ? "/src/program.html" : url.pathname;
    const file = path.normalize(path.join(root, wanted));
    const allowed = SERVED.some((folder) => file.startsWith(path.join(root, folder) + path.sep));
    if (!allowed) return void response.writeHead(404).end();
    fs.readFile(file, (error, data) => {
      if (error) return void response.writeHead(404).end();
      response.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
      response.end(data);
    });
  });

  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(port, "127.0.0.1", () =>
      resolve({
        programUrl: `http://localhost:${server.address().port}/program`,
        close: () => server.close(),
        broadcast: (show) => {
          const message = `data: ${JSON.stringify(show)}\n\n`;
          for (const listener of listeners) listener.write(message);
        },
      }),
    );
  });
}

module.exports = { startServer };
