// The Companion window: turn remote control on or off, copy how to connect, and copy any command's path.

const $ = (selector) => document.querySelector(selector);
let remote = null;
let show = null;

const el = (tag, props) => Object.assign(document.createElement(tag), props);

function copyButton(text) {
  const button = el("button", { type: "button", className: "quiet", textContent: "Copy" });
  button.addEventListener("click", () => copy(button, typeof text === "function" ? text() : text));
  return button;
}
function copy(button, text) {
  navigator.clipboard.writeText(text).then(() => {
    button.textContent = "Copied";
    setTimeout(() => (button.textContent = "Copy"), 1200);
  });
}

/** One command: what it does, its method and path, and a Copy button for the path. */
function command(what, path, method = "POST") {
  const code = el("code");
  code.append(el("span", { className: `method ${method.toLowerCase()}`, textContent: method }), el("span", { textContent: path }));
  const row = el("div", { className: "command" });
  row.append(el("span", { textContent: what, title: what }), el("div", { className: "copy-row" }), copyButton(path));
  row.children[1].append(code);
  return row;
}
function group(title, rows) {
  if (!rows.length) return [];
  const box = el("div", { className: "group" });
  box.append(el("h3", { textContent: title }), ...rows);
  return [box];
}

function render() {
  if (!remote) return;
  const on = remote.enabled;
  $("#dot").classList.toggle("on", on);
  $("#state").textContent = on ? "On" : "Off";
  $("#state-note").textContent = on ? `Listening on port ${remote.port} on your network` : "Companion can't reach Dryfly until you allow it.";
  $("#enabled").checked = on;
  $("#error").hidden = !remote.error;
  $("#error").textContent = remote.error ?? "";
  $("#connect").hidden = !on;
  $("#url").textContent = `http://${remote.hosts[0]}:${remote.port}`;
  $("#hosts").textContent = remote.hosts.length > 1 ? `If that name doesn't work, use ${remote.hosts.slice(1).map((h) => `http://${h}:${remote.port}`).join(" or ")}.` : "";
  $("#header").textContent = `Authorization: Bearer ${remote.key}`;
  if (!show) return;
  // ids never change, so buttons keep working when graphics are renamed or reordered
  const name = (item) => item.title || "Graphic";
  const decks = show.cart.filter((item) => item.presentation);
  $("#commands").replaceChildren(
    ...group("Show", [command("GO: take what's loaded, or fire the next cue", "/api/go"), command("Clear all and stop cues", "/api/stop"), command("Status, for button feedback", "/api/status", "GET")]),
    ...group("Cues", show.cues.map((cue) => command(`Fire ${cue.name} (or next, to make it next)`, `/api/cues/${cue.id}/fire`))),
    ...group("Graphics", show.cart.map((item) => command(`Take or clear ${name(item)} (or take, clear, update, load)`, `/api/graphics/${item.id}/toggle`))),
    ...group("Presentations", decks.flatMap((item) => [
      command(`Next step of ${name(item)} (or previous)`, `/api/graphics/${item.id}/next`),
      command(`Move ${name(item)} to a zone`, `/api/graphics/${item.id}/place/${show.zones[0]?.id ?? "full"}`),
    ])),
    ...group("3D models", show.cart.filter((item) => item.model).map((item) => command(`Move ${name(item)} to a zone`, `/api/graphics/${item.id}/place/${show.zones[0]?.id ?? "full"}`))),
    ...group("Slides zones", [
      ...show.zones.map((zone) => command(`Slides to ${zone.name}`, `/api/slides/${zone.id}`)),
      ...show.animations.map((animation) => command(`…with ${animation.name}: add to any slides path`, `?animation=${animation.id}`)),
    ]),
    ...group("Stingers", show.stingers.map((stinger) => command(`Play ${DryFlyStinger.name(stinger)}`, `/api/stingers/${stinger.id}/play`))),
  );
}

$("#enabled").addEventListener("change", async (event) => ((remote = await window.dryfly.setRemote({ enabled: event.target.checked })), render()));
for (const [id, director] of [["#export", false], ["#export-director", true]])
  $(id).addEventListener("click", async () => {
    const saved = await window.dryfly.exportCompanion(remote?.hosts?.[0], director);
    if (saved) $("#exported").textContent = `Saved ${saved}.`;
  });
$("#new-key").addEventListener("click", async () => ((remote = await window.dryfly.setRemote({ newKey: true })), render()));
for (const button of document.querySelectorAll("[data-copy]")) button.addEventListener("click", () => copy(button, $(button.dataset.copy).textContent));
window.dryfly.onRemote((next) => ((remote = next), render()));
window.dryfly.onShow((next) => ((show = next), render()));
Promise.all([window.dryfly.get(), window.dryfly.remote()]).then(([{ show: first }, remoteNow]) => ((show = first), (remote = remoteNow), render()));
