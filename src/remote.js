const http = require("node:http");
const crypto = require("node:crypto");

/**
 * Dryfly's remote control, for Companion on the director's computer (or anything that sends web requests).
 * Every request needs the header "Authorization: Bearer <key>".
 *
 *   POST /api/go                                    fire the next cue
 *   POST /api/stop                                  clear every graphic and stop waiting cues
 *   POST /api/graphics/<ref>/take|clear|toggle|update
 *   POST /api/graphics/<ref>/load                  load it, so the next GO takes it before the next cue
 *   POST /api/graphics/<ref>/next|previous         step a presentation, or an OGraf graphic with steps
 *   POST /api/graphics/<ref>/place/<zone>           move a presentation or 3D model to a slides zone
 *   POST /api/cues/<ref>/fire|next                  fire that cue now, or make it the next one
 *   POST /api/stingers/<ref>/play                   play a stinger; Dryfly cuts the switcher while it covers the screen
 *   POST /api/slides/<ref>                          move the slides to a zone: full, left, right, corner, off or your own
 *   POST /api/slides/<ref>?animation=<ref>          the same, with that animation instead of the zone's own
 *   GET  /api/status                                what's on air, the next cue and the slides' zone
 *   GET  /api/show                                  the cart, cues, stingers, slides zones and animations, by number, id and name
 *   GET  /api/take.png                              a picture of what GO takes next, for the director's TAKE button
 *
 * <ref> is a number in the list (1 is first), an id, or a name.
 */

function sameKey(given, key) {
  const a = Buffer.from(String(given));
  const b = Buffer.from(`Bearer ${key}`);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Returns a request handler. `act` runs a named action and throws a message the caller can read when it can't. */
function remoteHandler({ getKey, act, status, list, takePicture }) {
  return (request, response) => {
    const reply = (code, body) => {
      response.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      response.end(JSON.stringify(body));
    };
    if (!sameKey(request.headers.authorization ?? "", getKey())) return reply(401, { error: "Missing or wrong key. Send the header Authorization: Bearer <key> shown in Dryfly." });

    const url = new URL(request.url, "http://dryfly");
    let parts;
    try {
      parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    } catch {
      return reply(400, { error: `Bad path ${url.pathname}: write a % in a name as %25.` });
    }
    if (parts[0] !== "api") return reply(404, { error: "Commands start with /api/." });
    const [, what, ref, verb] = parts;

    if (request.method === "GET" && what === "status" && parts.length === 2) return reply(200, status());
    if (request.method === "GET" && what === "show" && parts.length === 2) return reply(200, list());
    if (request.method === "GET" && what === "take.png" && parts.length === 2) {
      return takePicture().then(
        (png) => (response.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "no-store" }), response.end(png)),
        (error) => reply(500, { error: error.message }),
      );
    }
    if (request.method !== "POST") return reply(405, { error: "Send commands as POST. Only /api/status, /api/show and /api/take.png are GET." });

    let command = null;
    if (what === "go" && parts.length === 2) command = ["go"];
    if (what === "stop" && parts.length === 2) command = ["stop"];
    if (what === "graphics" && ["take", "clear", "toggle", "update", "next", "previous", "load"].includes(verb) && parts.length === 4) command = [verb, ref];
    if (what === "cues" && ["fire", "next"].includes(verb) && parts.length === 4) command = [verb === "fire" ? "fire" : "standby", ref];
    if (what === "graphics" && verb === "place" && parts.length === 5) command = ["move", ref, parts[4]];
    if (what === "stingers" && verb === "play" && parts.length === 4) command = ["play", ref];
    if (what === "slides" && parts.length === 3) command = url.searchParams.has("animation") ? ["place", ref, url.searchParams.get("animation")] : ["place", ref];
    if (!command) return reply(404, { error: `Unknown command ${request.method} /${parts.join("/")}.` });

    try {
      act(...command);
      reply(200, status());
    } catch (error) {
      reply(error.status ?? 404, { error: error.message });
    }
  };
}

/** Starts listening on every network interface, so other computers can reach it. */
function startRemote({ port, ...options }) {
  const server = http.createServer(remoteHandler(options));
  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(port, "0.0.0.0", () => resolve(server));
  });
}

module.exports = { startRemote, remoteHandler };
