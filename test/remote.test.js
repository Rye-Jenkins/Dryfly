const test = require("node:test");
const assert = require("node:assert");
const http = require("node:http");
const { remoteHandler } = require("../src/remote.js");

async function withRemote(run) {
  const calls = [];
  const act = (...command) => {
    if (command[1] === "missing") throw new Error("No graphic missing");
    if (command[1] === "busy") throw Object.assign(new Error("Not connected to the switcher"), { status: 409 });
    calls.push(command);
  };
  const server = http.createServer(remoteHandler({ getKey: () => "secret", act, status: () => ({ next: "Open" }), list: () => ({ cues: [{ number: 1, id: "c1", name: "Open" }] }), takePicture: async () => Buffer.from("PNG") }));
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (method, path, key = "secret") =>
    fetch(base + path, { method, headers: key ? { Authorization: `Bearer ${key}` } : {} }).then(async (r) => [r.status, await r.json()]);
  try {
    await run(send, calls, base);
  } finally {
    server.close();
  }
}

test("refuses requests without the right key", () =>
  withRemote(async (send, calls) => {
    assert.equal((await send("POST", "/api/go", null))[0], 401);
    assert.equal((await send("POST", "/api/go", "wrong"))[0], 401);
    assert.equal(calls.length, 0);
  }));

test("turns each command into an action and replies with the status", () =>
  withRemote(async (send, calls) => {
    assert.deepEqual(await send("POST", "/api/go"), [200, { next: "Open" }]);
    await send("POST", "/api/stop");
    await send("POST", "/api/graphics/2/take");
    await send("POST", "/api/graphics/Presenter%20name/clear");
    await send("POST", "/api/cues/Open/fire");
    await send("POST", "/api/cues/3/next");
    await send("POST", "/api/slides/corner");
    await send("POST", "/api/stingers/Wipe/play");
    await send("POST", "/api/slides/6");
    await send("POST", "/api/slides/Lectern%20wide");
    await send("POST", "/api/slides/corner?animation=Slow%20fade");
    await send("POST", "/api/graphics/Talk/next");
    await send("POST", "/api/graphics/4/previous");
    await send("POST", "/api/graphics/Talk/place/corner");
    await send("POST", "/api/graphics/3/load");
    assert.deepEqual(calls, [["go"], ["stop"], ["take", "2"], ["clear", "Presenter name"], ["fire", "Open"], ["standby", "3"], ["place", "corner"], ["play", "Wipe"], ["place", "6"], ["place", "Lectern wide"], ["place", "corner", "Slow fade"], ["next", "Talk"], ["previous", "4"], ["move", "Talk", "corner"], ["load", "3"]]);
  }));

test("explains unknown commands, wrong methods and missing graphics", () =>
  withRemote(async (send, _calls, base) => {
    assert.equal((await send("POST", "/api/slides/left/now"))[0], 404);
    assert.deepEqual(await send("POST", "/api/slides/missing"), [404, { error: "No graphic missing" }]);
    assert.equal((await send("GET", "/api/go"))[0], 405);
    assert.equal((await send("POST", "/api/cues/50%/fire"))[0], 400);
    assert.deepEqual(await send("POST", "/api/graphics/missing/take"), [404, { error: "No graphic missing" }]);
    assert.deepEqual(await send("POST", "/api/stingers/busy/play"), [409, { error: "Not connected to the switcher" }]);
    assert.deepEqual(await send("GET", "/api/status"), [200, { next: "Open" }]);
    assert.deepEqual(await send("GET", "/api/show"), [200, { cues: [{ number: 1, id: "c1", name: "Open" }] }]);
    assert.equal((await send("GET", "/api/show", "wrong"))[0], 401);
    const picture = await fetch(base + "/api/take.png", { headers: { Authorization: "Bearer secret" } });
    assert.equal(picture.headers.get("content-type"), "image/png");
    assert.equal(await picture.text(), "PNG");
  }));
