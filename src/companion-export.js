// A Companion page of buttons for the show, to import in Companion (Import / Export → Import configuration):
// a Generic HTTP connection to this Mac with Dryfly's key, and a button for GO, Clear all, each cue, graphic,
// presentation step, slides zone and stinger, a row per kind, eight to a row. Written in Companion 3's page format
// (version 6), which Companion 5 still imports and upgrades; checked by importing into Companion 5.1.4.
// Generic HTTP can't read Dryfly's status, so the buttons send commands only: they don't light up. The director page's
// TAKE is the exception: it shows a picture of what it takes next, fetched with Generic HTTP's Image from URL feedback.

const COLUMNS = 8;
const WHITE = 0xffffff;
const COLOURS = { go: 0x2a7a3b, clear: 0xb3262a, cue: 0x2f5f8a, graphic: 0x3a4048, step: 0x8a5a1f, zone: 0x2f6f6a, stinger: 0x6a3f8a };

const label = (text) => String(text || "").trim().slice(0, 40);
const graphicName = (item) => label(item.title || item.fields?.name || item.fields?.headline || item.fields?.text) || "Graphic";
const stingerName = (s) => label((s.videoFile && s.name) || s.head) || "Stinger";

/** The show's lists by number, id and name, for the Dryfly Companion module's dropdowns (GET /api/show). */
function showList(show) {
  const list = (entries, name, more = () => ({})) => (entries ?? []).map((entry, index) => ({ number: index + 1, id: entry.id, name: name(entry), ...more(entry) }));
  return {
    cart: list(show.cart, graphicName, (item) => ({ presentation: Boolean(item.presentation), model: Boolean(item.model) })),
    cues: list(show.cues, (cue) => label(cue.name) || "Cue"),
    stingers: list(show.stingers, stingerName),
    zones: list(show.zones, (zone) => label(zone.name) || zone.id),
    animations: list(show.animations, (animation) => label(animation.name) || animation.id),
  };
}

/** The page and its connection for this show, reaching Dryfly at base (http://host:port) with key. */
// The director page is only TAKE (GO), Clear all and the stingers: the operator loads, the director takes.
function companionPage({ show, base, key, name = "Dryfly", director = false }) {
  let n = 0;
  const post = (path) => ({
    id: `dryfly-${++n}`,
    action: "post",
    instance: "dryfly",
    options: { url: path, body: "", header: JSON.stringify({ Authorization: `Bearer ${key}` }), contenttype: "application/json", result_stringify: true, jsonResultDataVariable: "", statusCodeVariable: "" },
    delay: 0,
  });
  // The director's TAKE shows what it takes next: Generic HTTP's Image from URL polls Dryfly's picture of it every second.
  // No style, as Companion 3 writes advanced feedbacks: Companion 5 then draws its picture onto the button when it upgrades it.
  const picture = () => ({ id: `dryfly-${++n}`, type: "imageFromUrl", instance_id: "dryfly", options: { url: "/api/take.png", header: JSON.stringify({ Authorization: `Bearer ${key}` }), interval: 1000 }, isInverted: false });
  const button = (text, colour, path, feedbacks = []) => ({
    type: "button",
    style: { text, size: feedbacks.length ? "14" : "auto", png: null, alignment: feedbacks.length ? "center:top" : "center:center", pngalignment: "center:center", color: WHITE, bgcolor: colour, show_topbar: "default" },
    options: { relativeDelta: false, rotaryActions: false, stepAutoProgress: true },
    feedbacks,
    steps: { 0: { action_sets: { down: [post(path)], up: [] }, options: { runWhileHeld: [] } } },
  });
  const id = encodeURIComponent;

  // Each kind starts a new row; a long kind carries on over as many rows as it needs
  const kinds = [
    [director ? button("TAKE", COLOURS.go, "/api/go", [picture()]) : button("GO", COLOURS.go, "/api/go"), button("Clear all", COLOURS.clear, "/api/stop"), ...(show.stingers ?? []).map((s) => button(`▶ ${stingerName(s)}`, COLOURS.stinger, `/api/stingers/${id(s.id)}/play`))],
    (show.cues ?? []).map((cue, index) => button(`${index + 1}. ${label(cue.name) || "Cue"}`, COLOURS.cue, `/api/cues/${id(cue.id)}/fire`)),
    (show.cart ?? []).map((item) => button(graphicName(item), COLOURS.graphic, `/api/graphics/${id(item.id)}/toggle`)),
    (show.cart ?? []).filter((item) => item.presentation).flatMap((item) => [
      button(`${graphicName(item)} ◀`, COLOURS.step, `/api/graphics/${id(item.id)}/previous`),
      button(`${graphicName(item)} ▶`, COLOURS.step, `/api/graphics/${id(item.id)}/next`),
    ]),
    (show.zones ?? []).map((zone) => button(`Slides ${label(zone.name) || zone.id}`, COLOURS.zone, `/api/slides/${id(zone.id)}`)),
  ].slice(0, director ? 1 : undefined);
  const controls = {};
  let row = 0;
  for (const buttons of kinds.filter((list) => list.length)) {
    buttons.forEach((entry, index) => ((controls[row + Math.floor(index / COLUMNS)] ??= {})[index % COLUMNS] = entry));
    row += Math.ceil(buttons.length / COLUMNS);
  }
  return {
    version: 6,
    type: "page",
    page: { name, controls, gridSize: { minColumn: 0, maxColumn: COLUMNS - 1, minRow: 0, maxRow: Math.max(3, row - 1) } },
    instances: { dryfly: { instance_type: "generic-http", label: name, config: { prefix: base }, isFirstInit: false, lastUpgradeIndex: -1, enabled: true, sortOrder: 0 } },
    oldPageNumber: 1,
  };
}

module.exports = { companionPage, showList };
