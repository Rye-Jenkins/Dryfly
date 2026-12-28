// Dryfly's actions, feedbacks, presets and variables, built from the show Dryfly lists at GET /api/show and the
// status at GET /api/status. Plain functions with no Companion import, so they can be tested on their own.

const WHITE = 0xffffff;
const BLACK = 0x000000;
const COLOURS = { go: 0x2a7a3b, loaded: 0x2a7a3b, cue: 0x1f4a2b, nothing: 0x2a2d33, clear: 0xb3262a, graphic: 0x3a4048, onAir: 0xc81e1e, next: 0xe0a800, step: 0x8a5a1f, zone: 0x2f6f6a, stinger: 0x6a3f8a };

/**
 * Where Dryfly answers, from the address as typed: a name or IP address, or a pasted URL such as
 * http://192.168.2.61:4849/ (spaces, path and all), whose own port wins over the Port field. Null if it isn't an address.
 */
export function baseUrl(host, port) {
  let text = host.trim();
  if (!/^[a-z]+:\/\//i.test(text)) text = `http://${(text.match(/:/g) ?? []).length > 1 && !text.startsWith("[") ? `[${text}]` : text}`; // a bare IPv6 address
  try {
    const url = new URL(text);
    if (!url.hostname) return null;
    return `http://${url.hostname}:${url.port || port || 4849}`;
  } catch {
    return null;
  }
}

export const EMPTY_SHOW = { cart: [], cues: [], stingers: [], zones: [], animations: [] };

const choices = (entries) => entries.map((entry) => ({ id: entry.id, label: `${entry.number}. ${entry.name}` }));
const dropdown = (id, label, entries, extra = []) => {
  const list = [...extra, ...choices(entries)];
  return { type: "dropdown", id, label, choices: list, default: list[0]?.id ?? "" };
};
const id = encodeURIComponent;

/** What TAKE takes next, as Dryfly's own TAKE picture shows it: the loaded graphic, else the next cue. */
export function takeLook(status) {
  if (status?.loaded) return { text: `TAKE\\nLOADED\\n${status.loaded.name || "Graphic"}`, bgcolor: COLOURS.loaded, color: WHITE };
  if (status?.next) return { text: `TAKE\\nCUE ${status.next.number}\\n${status.next.name || "Cue"}`, bgcolor: COLOURS.cue, color: WHITE };
  return { text: "TAKE\\nNothing next", bgcolor: COLOURS.nothing, color: WHITE };
}

/** The actions, with dropdowns filled from the show. send(path) POSTs to Dryfly. */
export function actionDefinitions(show, send) {
  const presentations = show.cart.filter((item) => item.presentation);
  return {
    go: { name: "GO / TAKE", description: "Take the loaded graphic, or fire the next cue", options: [], callback: () => send("/api/go") },
    stop: { name: "Clear all", description: "Clear every graphic and stop waiting cues", options: [], callback: () => send("/api/stop") },
    graphic: {
      name: "Graphic: take, clear, toggle or load",
      options: [
        dropdown("graphic", "Graphic", show.cart),
        { type: "dropdown", id: "do", label: "Do", default: "toggle", choices: [{ id: "toggle", label: "Take or clear (toggle)" }, { id: "take", label: "Take" }, { id: "clear", label: "Clear" }, { id: "load", label: "Load (the next TAKE takes it)" }] },
      ],
      callback: ({ options }) => send(`/api/graphics/${id(options.graphic)}/${options.do}`),
    },
    cue: {
      name: "Cue: fire or make next",
      options: [dropdown("cue", "Cue", show.cues), { type: "dropdown", id: "do", label: "Do", default: "fire", choices: [{ id: "fire", label: "Fire now" }, { id: "next", label: "Make it the next cue" }] }],
      callback: ({ options }) => send(`/api/cues/${id(options.cue)}/${options.do}`),
    },
    stinger: { name: "Play stinger", options: [dropdown("stinger", "Stinger", show.stingers)], callback: ({ options }) => send(`/api/stingers/${id(options.stinger)}/play`) },
    slides: {
      name: "Slides to zone",
      options: [dropdown("zone", "Zone", show.zones), dropdown("animation", "Animation", show.animations, [{ id: "", label: "The zone's own" }])],
      callback: ({ options }) => send(`/api/slides/${id(options.zone)}${options.animation ? `?animation=${id(options.animation)}` : ""}`),
    },
    presentation: {
      name: "Presentation: next or previous step",
      options: [dropdown("graphic", "Presentation", presentations), { type: "dropdown", id: "do", label: "Step", default: "next", choices: [{ id: "next", label: "Next" }, { id: "previous", label: "Previous" }] }],
      callback: ({ options }) => send(`/api/graphics/${id(options.graphic)}/${options.do}`),
    },
  };
}

/** The feedbacks: getStatus() is Dryfly's last /api/status (null while not connected). */
export function feedbackDefinitions(show, getStatus) {
  const boolean = (name, options, test, bgcolor, color = WHITE) => ({ type: "boolean", name, options, defaultStyle: { bgcolor, color }, callback: ({ options }) => Boolean(getStatus() && test(getStatus(), options)) });
  return {
    take: { type: "advanced", name: "TAKE shows what it takes (loaded graphic, else next cue)", options: [], affectedProperties: ["text", "bgcolor", "color"], callback: () => (getStatus() ? takeLook(getStatus()) : {}) },
    onAir: boolean("Graphic is on air", [dropdown("graphic", "Graphic", show.cart)], (s, o) => s.onAir?.some((item) => item.id === o.graphic), COLOURS.onAir),
    loaded: boolean("Graphic is loaded", [dropdown("graphic", "Graphic", show.cart, [{ id: "", label: "Any graphic" }])], (s, o) => Boolean(s.loaded) && (!o.graphic || s.loaded.id === o.graphic), COLOURS.loaded),
    cueNext: boolean("Cue is next", [dropdown("cue", "Cue", show.cues)], (s, o) => s.next?.id === o.cue, COLOURS.next, BLACK),
    slidesZone: boolean("Slides are in zone", [dropdown("zone", "Zone", show.zones)], (s, o) => s.slides === o.zone, COLOURS.zone),
  };
}

export const variableDefinitions = {
  loaded: { name: "Loaded graphic's name (empty when none)" },
  next_cue: { name: "Next cue's name" },
  next_cue_number: { name: "Next cue's number" },
  slides_zone: { name: "Slides zone's name" },
  on_air: { name: "Graphics on air, by name" },
};

export function variableValues(status) {
  return {
    loaded: status?.loaded?.name ?? "",
    next_cue: status?.next?.name ?? "",
    next_cue_number: status?.next?.number ?? "",
    slides_zone: status?.zone?.name ?? status?.slides ?? "",
    on_air: (status?.onAir ?? []).map((item) => item.name).join(", "),
  };
}

/** Ready-made buttons, a section per kind, as the ATEM module has a button per input. Returns [structure, presets]. */
export function presetDefinitions(show) {
  const presets = {};
  const sections = [];
  const button = (key, name, text, bgcolor, actions, feedbacks = [], size = "auto") => {
    presets[key] = { type: "simple", name, style: { text, size, color: WHITE, bgcolor }, steps: [{ down: actions, up: [] }], feedbacks };
    return key;
  };
  const section = (sectionId, name, keys) => keys.length && sections.push({ id: sectionId, name, definitions: keys });
  const act = (actionId, options = {}) => ({ actionId, options });
  const lit = (feedbackId, options, bgcolor, color = WHITE) => ({ feedbackId, options, style: { bgcolor, color } });

  section("show", "Show", [
    button("take", "TAKE: shows what it takes", "TAKE", COLOURS.go, [act("go")], [{ feedbackId: "take", options: {} }]),
    button("go", "GO", "GO", COLOURS.go, [act("go")]),
    button("stop", "Clear all", "Clear all", COLOURS.clear, [act("stop")]),
  ]);
  section("graphics", "Graphics (take or clear)", show.cart.map((item) => button(`graphic_${item.id}`, item.name, item.name, COLOURS.graphic, [act("graphic", { graphic: item.id, do: "toggle" })], [lit("onAir", { graphic: item.id }, COLOURS.onAir), lit("loaded", { graphic: item.id }, COLOURS.loaded)])));
  section("load", "Load graphics", show.cart.map((item) => button(`load_${item.id}`, `Load ${item.name}`, `LOAD\\n${item.name}`, COLOURS.graphic, [act("graphic", { graphic: item.id, do: "load" })], [lit("loaded", { graphic: item.id }, COLOURS.loaded)])));
  section("cues", "Cues", show.cues.map((cue) => button(`cue_${cue.id}`, `${cue.number}. ${cue.name}`, `${cue.number}. ${cue.name}`, COLOURS.cue, [act("cue", { cue: cue.id, do: "fire" })], [lit("cueNext", { cue: cue.id }, COLOURS.next, BLACK)])));
  section("stingers", "Stingers", show.stingers.map((s) => button(`stinger_${s.id}`, s.name, `▶ ${s.name}`, COLOURS.stinger, [act("stinger", { stinger: s.id })])));
  section("zones", "Slides zones", show.zones.map((zone) => button(`zone_${zone.id}`, `Slides ${zone.name}`, `Slides\\n${zone.name}`, COLOURS.zone, [act("slides", { zone: zone.id, animation: "" })], [lit("slidesZone", { zone: zone.id }, COLOURS.go)])));
  section("presentations", "Presentation steps", show.cart.filter((item) => item.presentation).flatMap((item) => ["previous", "next"].map((step) => button(`${step}_${item.id}`, `${item.name} ${step}`, `${item.name} ${step === "next" ? "▶" : "◀"}`, COLOURS.step, [act("presentation", { graphic: item.id, do: step })]))));
  return [sections, presets];
}
