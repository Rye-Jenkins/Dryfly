// The control window: place the slides, add and edit graphics and cues, and take them on and off air.
// What's on air changes only through the app (dryfly.toggle, go, stop…); edits go through save().

let show;
let steps = { undo: null, redo: null }; // what Undo and Redo would do, in words
let tables = {}; // the graphics' spreadsheets by file: { headings, rows } or { error }
let looks = []; // files in looks/: { name, fields }
let view = "graphics"; // or "cues", "stingers" or "sounds"
let selected = null; // id of the graphic open in the editor
let selectedCue = null; // id of the cue open in the editor
let showThemeOpen = false; // the Show theme panel is in the editor
let outputOpen = false; // the UltraStudio panel is in the editor
let selectedStinger = null; // id of the stinger open in the editor
let selectedSound = null; // id of the sound open in the editor
const sounding = new Map(); // sound id → its Audio while playing, here in the control window
const videoSound = new Map(); // video graphic id → { audio, startAt, outAt, timers }: its sound, out of this Mac
let switcherOpen = false; // the Switcher panel is in the editor
let zonesOpen = false; // the Slides zones panel is in the editor
let projectOpen = false; // the Projects panel is in the editor
let programOrigin = ""; // where the app serves its pages, for images and decks
let remote = null; // remote control settings from the app

const $ = (selector) => document.querySelector(selector);
// Each graphic carries the name the operator sees, so Companion's status and commands can use it too
const save = (own = false) => {
  for (const item of show.cart) item.title = headline(item);
  // Main times the cut from these, so they're worked out here, where Stinger50's engine is
  for (const stinger of show.stingers) Object.assign(stinger, DryFlyStinger.timing(stinger), { title: DryFlyStinger.name(stinger) });
  return window.dryfly.set(show, own);
};
const selectedItem = () => show.cart.find((item) => item.id === selected);
const newId = () => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const label = (name) => name.charAt(0).toUpperCase() + name.slice(1).replace(/[-_]/g, " ");

/** What a graphic is called in the list and the editor. */
function kindName(item) {
  return item.ograf ? item.ograf.name : item.model ? "3D model" : item.presentation ? "Presentation" : item.video ? "Video" : item.image ? "Image" : item.look ? label(item.look) : LTE.TYPES[item.type].name;
}

/** Whether a graphic is one of Overlay50's, drawn in a theme. */
const themed = (item) => !(item.look || item.image || item.video || item.presentation || item.model || item.ograf);

const IMAGE_FIELDS = [{ k: "name", label: "Name" }, { k: "align", label: "Position", kind: "seg", opts: ["full", "left", "center", "right"] }];
const imageUrl = (item) => programOrigin + DryFlyShow.mediaPath(item);
const fileUrl = (file) => `file://${file.split("/").map(encodeURIComponent).join("/")}`;
const MISSING = "✕ File missing";
/** Takes or clears a graphic; the app refuses one whose file is missing, and says why. */
const toggleGraphic = (id) => window.dryfly.toggle(id).then((result) => result?.error && alert(result.error));

/** The fields a graphic shows in the editor: Overlay50's own definitions, or a look's placeholders as text. */
function fieldsFor(item) {
  if (item.image || item.video) return IMAGE_FIELDS;
  if (item.presentation || item.model) return [IMAGE_FIELDS[0]];
  if (item.ograf) return item.ograf.fields.filter((field) => !field.hidden);
  if (!item.look) return LTE.TYPES[item.type].fields;
  const found = looks.find((entry) => entry.name === item.look);
  const text = found?.fields ?? Object.keys(item.fields).filter((k) => !k.startsWith("--"));
  return [...text.map((k) => ({ k, label: label(k) })), ...(found?.controls ?? [])];
}

/** The first filled-in text field: what the operator reads in the list. */
function headline(item) {
  for (const field of fieldsFor(item)) {
    if ((!field.kind || field.kind === "area") && item.fields[field.k]) return String(item.fields[field.k]).split("\n")[0];
  }
  return kindName(item);
}

const waiting = (item) => item.live && JSON.stringify(item.air) !== JSON.stringify(DryFlyShow.snapshot(item, show));
const themeOf = (item) => DryFlyShow.themeOf(item, show);
const selectedCueEntry = () => show.cues.find((cue) => cue.id === selectedCue);

// Theme fonts for the thumbnails; redraw once they arrive
const fontsAsked = new Set();
let fontsLoaded = 0;
function loadFonts(theme) {
  const specs = LTE.fontSpecs(theme); // by font, not theme id: the show's own themes can change font
  if (fontsAsked.has(specs.join())) return;
  fontsAsked.add(specs.join());
  Promise.all(specs.map((f) => document.fonts.load(f).catch(() => {}))).then(() => (fontsLoaded++, drawThumbs()));
}

/** The 16:9 box around a graphic at full size, a little roomy, in 960 × 540 frame pixels, and that frame. */
function frameOf(cfg) {
  const [FW, FH] = [960, 540];
  const full = Object.assign(document.createElement("canvas"), { width: FW, height: FH });
  const fctx = full.getContext("2d", { willReadFrequently: true });
  fctx.scale(FW / LTE.W, FH / LTE.H);
  LTE.render(fctx, cfg, { p: 1, time: 0.3, now: new Date() });
  const { data } = fctx.getImageData(0, 0, FW, FH);
  let [left, top, right, bottom] = [FW, FH, 0, 0];
  for (let y = 0; y < FH; y++) {
    for (let x = 0; x < FW; x++) {
      if (data[(y * FW + x) * 4 + 3] > 8) [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
    }
  }
  if (right <= left) return null;
  let w = (right - left) * 1.15 + 8;
  let h = (bottom - top) * 1.15 + 8;
  if (w / h > 16 / 9) h = (w * 9) / 16;
  else w = (h * 16) / 9;
  return { full, x: (left + right) / 2 - w / 2, y: (top + bottom) / 2 - h / 2, w, h };
}

/** Keeps something drawn, dropping the oldest past 200: every keystroke draws a new one, and they'd pile up over a show. */
function keep(map, key, value) {
  if (map.size >= 200) map.delete(map.keys().next().value);
  map.set(key, value);
}
const thumbs = new Map(); // what a graphic looks like → its finished thumbnail, so typing doesn't redraw every row
function drawThumb(canvas, item) {
  const ratio = devicePixelRatio || 1;
  canvas.width = 112 * ratio;
  canvas.height = 63 * ratio;
  if (item.image || item.video) return drawImageThumb(canvas, item);
  if (!themed(item)) return; // looks, OGraf graphics, decks and models are HTML: shown live in the program monitor only
  const { palette } = themeOf(item);
  const theme = DryFlyShow.tunedTheme(LTE, themeOf(item).theme, palette, item);
  const key = JSON.stringify([item.type, theme, palette, item.fields, fontsLoaded, LTE.THEMES[theme]]); // the show's own themes change
  if (thumbs.has(key)) return canvas.getContext("2d").drawImage(thumbs.get(key), 0, 0);
  loadFonts(theme);
  // Show just the part of the frame with the graphic in it, so it reads at a glance
  const box = frameOf({ type: item.type, theme, palette, fields: item.fields });
  if (!box) return;
  canvas.getContext("2d").drawImage(box.full, box.x, box.y, box.w, box.h, 0, 0, canvas.width, canvas.height);
  const kept = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height });
  kept.getContext("2d").drawImage(canvas, 0, 0);
  keep(thumbs, key, kept);
}

// Theme previews: small canvases that play a graphic in and out on a loop, drawn only while on screen
const previews = new Map(); // canvas → () => the graphic it shows
const previewBoxes = new Map(); // what it shows → where it sits in the frame
const onScreen = new Set();
let previewFrame = 0;
const previewWatch = new IntersectionObserver((entries) => {
  for (const entry of entries) entry.isIntersecting ? onScreen.add(entry.target) : onScreen.delete(entry.target);
  if (onScreen.size && !previewFrame) previewFrame = requestAnimationFrame(drawPreviews);
});
function preview(canvas, cfg) {
  previews.set(canvas, cfg);
  previewWatch.observe(canvas);
}
function drawPreviews(now) {
  previewFrame = 0;
  if (!onScreen.size) return;
  const t = (now / 1000) % 3.2; // in, hold, out, a beat of nothing
  const p = LTE.phaseAt(t, { in: 0.7, hold: 1.6, out: 0.5 });
  for (const canvas of onScreen) {
    if (!canvas.isConnected) {
      onScreen.delete(canvas), previews.delete(canvas), previewWatch.unobserve(canvas);
      continue;
    }
    const cfg = previews.get(canvas)();
    const ratio = devicePixelRatio || 1;
    const [w, h] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    const key = JSON.stringify([cfg, fontsLoaded, LTE.THEMES[cfg.theme]]);
    loadFonts(cfg.theme);
    if (!previewBoxes.has(key)) keep(previewBoxes, key, frameOf(cfg));
    const box = previewBoxes.get(key);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!box) continue;
    // The camera picture behind it, zoomed to the same box, so the graphic sits on the shot at its true size
    const [cw, ch] = [canvas.clientWidth, canvas.clientHeight];
    const size = `${(cw * 960) / box.w}px ${(ch * 540) / box.h}px, 10px 10px`;
    if (canvas.style.backgroundSize !== size) Object.assign(canvas.style, { backgroundSize: size, backgroundPosition: `${(-box.x * cw) / box.w}px ${(-box.y * ch) / box.h}px, 0 0` });
    // Draw straight into the small canvas, through the box, so each frame costs one small render
    ctx.scale(w / box.w, h / box.h);
    ctx.translate(-box.x, -box.y);
    ctx.scale(960 / LTE.W, 540 / LTE.H);
    LTE.render(ctx, cfg, { p, time: t, now: new Date() });
  }
  if (onScreen.size) previewFrame = requestAnimationFrame(drawPreviews);
}

const CATEGORY_NAMES = { mine: "Your themes", news: "News", sports: "Sports and gaming", business: "Business", stage: "Stage and classroom", playful: "Playful" };

/** A grid of every theme, each tile previewing `cfg(theme)`; picking a tile calls onPick. */
function themeTiles(container, cfg, onPick) {
  container.replaceChildren(
    ...Object.entries(LTE.CATS).flatMap(([category, ids]) => {
      const heading = Object.assign(document.createElement("p"), { className: "menu-label", textContent: CATEGORY_NAMES[category] ?? label(category) });
      return [
        heading,
        ...ids.map((id) => {
          const tile = document.createElement("button");
          tile.type = "button";
          tile.dataset.theme = id;
          tile.setAttribute("role", "radio");
          const canvas = Object.assign(document.createElement("canvas"), { className: "preview" });
          canvas.setAttribute("aria-hidden", "true");
          preview(canvas, () => cfg(id));
          tile.append(canvas, LTE.THEMES[id].name);
          tile.title = LTE.THEMES[id].note;
          tile.addEventListener("click", () => onPick(id));
          return tile;
        }),
      ];
    }),
  );
}
const markTile = (container, theme) => {
  for (const tile of container.querySelectorAll("[data-theme]")) tile.setAttribute("aria-checked", String(tile.dataset.theme === theme));
};

const images = new Map(); // image or video address → its loaded <img> or <video> (its first frame), for thumbnails
function drawImageThumb(canvas, item) {
  const src = imageUrl(item);
  const key = `${src}\n${item.path ?? ""}`;
  const load = () => (item.video ? Object.assign(document.createElement("video"), { muted: true, preload: "auto", src, onloadeddata: drawThumbs }) : Object.assign(new Image(), { src, onload: drawThumbs }));
  if (!images.has(key)) images.set(key, load());
  const img = images.get(key);
  const [width, height] = item.video ? [img.videoWidth, img.videoHeight] : [img.naturalWidth, img.naturalHeight];
  if (!width || (item.video ? img.readyState < 2 : !img.complete)) return;
  const fit = Math.min(canvas.width / width, canvas.height / height);
  const [w, h] = [width * fit, height * fit];
  canvas.getContext("2d").drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
}

function drawThumbs() {
  for (const canvas of document.querySelectorAll(".thumb")) {
    const item = show.cart.find((entry) => entry.id === canvas.dataset.item);
    if (item) drawThumb(canvas, item);
  }
}

function render() {
  $("#remote-dot").classList.toggle("on", Boolean(remote?.enabled));
  const lamp = (dot, good, waiting, bad) => (dot.classList.toggle("on", good), dot.classList.toggle("wait", waiting), dot.classList.toggle("bad", bad));
  const output = show.ultrastudioState?.state;
  lamp($("#output-dot"), output === "on", output === "starting", output === "error");
  $("#output-open").title = show.ultrastudioState?.text || "UltraStudio output is off";
  for (const dot of [$("#switcher-dot"), $("#switcher-title-dot")]) lamp(dot, show.switcherState === "connected", show.switcherState === "connecting", show.switcherState === "lost");
  $("#switcher-title").title = SWITCHER_STATUS[show.switcherState] ?? "";
  const live = show.cart.filter((item) => item.live).length;
  const stinger = show.playing && Date.now() < show.playing.endsAt;
  $("#on-air").hidden = !live && !stinger;
  $("#on-air").textContent = stinger ? "Stinger" : `On air · ${live}`;
  $("#key-off").hidden = !((live || stinger) && show.switcher.key && show.keyState?.onAir === false);
  $("#zone-buttons").replaceChildren(
    ...show.zones.map((zone) => {
      const button = document.createElement("button");
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", String(zone.id === show.slides.position));
      button.textContent = zone.name || "Unnamed";
      button.title = ZONE_KEYS[zone.id] ? `${button.textContent} (${ZONE_KEYS[zone.id].toUpperCase()})` : button.textContent;
      button.addEventListener("click", () => window.dryfly.place(zone.id));
      return button;
    }),
  );
  if (document.activeElement !== $("#slides-url")) $("#slides-url").value = show.slides.url;
  for (const tab of document.querySelectorAll("[data-view]")) tab.setAttribute("aria-selected", String(tab.dataset.view === view));
  for (const part of document.querySelectorAll("[data-view-only]")) part.hidden = part.dataset.viewOnly !== view;
  const empty = { graphics: !show.cart.length, cues: !show.cues.length, stingers: !show.stingers.length, sounds: !show.sounds.length }[view];
  $("#cart-empty").hidden = !empty;
  $("#cart-empty").textContent = {
    graphics: "No graphics yet. Add one to get started.",
    cues: "No cues yet. Put graphics on air, then Add cue to record them as a cue.",
    stingers: "No stingers yet. Add one, then set the switcher so Dryfly can cut under it.",
    sounds: "No sounds yet. Add a sound file to play it out of this Mac.",
  }[view];
  for (const [id, keys] of [["undo", "⌘Z"], ["redo", "⇧⌘Z"]]) {
    $(`#${id}`).disabled = !steps[id];
    $(`#${id}`).title = steps[id] ? `${label(id)}: ${steps[id]} (${keys})` : `Nothing to ${id}`;
  }
  placeNext();
  renderCues();
  renderStingers();
  renderSounds();

  $("#cart-list").replaceChildren(
    ...show.cart.map((item, index) => {
      const row = document.createElement("li");
      row.className = "item" + (item.live ? " live" : "") + (item.id === show.loaded ? " loaded" : "") + (item.missing ? " missing" : "");
      draggable(row, index, show.cart);
      row.setAttribute("aria-current", String(item.id === selected));
      row.innerHTML = `<span class="key"></span><canvas class="thumb" aria-hidden="true"></canvas><div class="what"><strong></strong><span></span></div><span class="slot"></span><button class="take"></button>`;
      row.querySelector(".key").textContent = index < 9 ? String(index + 1) : "";
      row.querySelector(".thumb").dataset.item = item.id;
      drawThumb(row.querySelector(".thumb"), item);
      row.querySelector("strong").textContent = headline(item);
      const timed = item.hold > 0 ? `, ${item.hold} s` : "";
      row.querySelector(".what span").textContent = (item.missing ? `${MISSING} · ` : "") + (DryFlyShow.stepped(item) ? `${kindName(item)}, ${DryFlyShow.stepText(item)}` : item.loadAt != null ? `${kindName(item)}, loaded to ${clock(item.loadAt)}` : !themed(item) ? kindName(item) : `${kindName(item)}, ${LTE.THEMES[themeOf(item).theme].name}${item.theme ? "" : " (show)"}`) + timed;
      if (waiting(item)) {
        const update = document.createElement("button");
        update.className = "update";
        update.textContent = "Update";
        update.addEventListener("click", (event) => (event.stopPropagation(), window.dryfly.update(item.id)));
        row.querySelector(".slot").replaceWith(update);
      } else if (!item.live) {
        // Load: ready on the Next monitor for GO (the director's Take in Companion); again to unload
        const load = document.createElement("button");
        load.className = "load";
        load.textContent = item.id === show.loaded ? "Unload" : "Load";
        load.title = "Ready it on the Next monitor: the next GO takes it, before the next cue";
        load.addEventListener("click", (event) => (event.stopPropagation(), window.dryfly.load(item.id === show.loaded ? null : item.id)));
        row.querySelector(".slot").replaceWith(load);
      }
      const take = row.querySelector(".take");
      take.textContent = item.live ? "Clear" : "Take";
      take.setAttribute("aria-label", `${item.live ? "Clear" : "Take"} ${headline(item)}`);
      take.addEventListener("click", (event) => (event.stopPropagation(), toggleGraphic(item.id)));
      row.addEventListener("click", () => select(item.id));
      return row;
    }),
  );
  renderEditor();
  syncHex();
}

/** Lets a row be dragged to a new place in its list. */
let dragFrom = null;
function draggable(row, index, list) {
  row.draggable = true;
  row.addEventListener("dragstart", (event) => ((dragFrom = index), row.classList.add("dragging"), (event.dataTransfer.effectAllowed = "move")));
  row.addEventListener("dragend", () => ((dragFrom = null), row.classList.remove("dragging")));
  row.addEventListener("dragover", (event) => (event.preventDefault(), row.classList.add("drop-before")));
  row.addEventListener("dragleave", () => row.classList.remove("drop-before"));
  row.addEventListener("drop", (event) => {
    event.preventDefault();
    row.classList.remove("drop-before");
    if (dragFrom === null || dragFrom === index) return;
    DryFlyShow.move(list, dragFrom, dragFrom < index ? index - 1 : index);
    save();
  });
}

const NEXT_LABELS = { go: "Wait for GO", continue: "Auto-continue", follow: "Auto-follow" };
const NEXT_HELP = {
  go: "Stops here until you press GO again.",
  continue: "Fires the next cue straight away, along with this one.",
  follow: "Fires the next cue when this one's timed graphics end.",
};

/** In words, what a cue does: "Take Live, Lower third · Slides to corner". */
function cueSummary(cue) {
  const name = (action) => {
    const item = show.cart.find((entry) => entry.id === action.item);
    return item ? headline(item) : "a removed graphic";
  };
  const parts = [];
  const takes = cue.actions.filter((a) => a.do === "take").map(name);
  const clears = cue.actions.filter((a) => a.do === "clear").map(name);
  if (takes.length) parts.push(`Take ${takes.join(", ")}`);
  if (clears.length) parts.push(`Clear ${clears.join(", ")}`);
  const steps = cue.actions.filter((a) => a.do === "next").map(name);
  if (steps.length) parts.push(`Next step of ${steps.join(", ")}`);
  const animation = show.animations.find((entry) => entry.id === cue.animation);
  if (cue.slides) parts.push(`Slides to ${show.zones.find((zone) => zone.id === cue.slides)?.name ?? "a removed zone"}${animation ? ` (${animation.name})` : ""}`);
  const stinger = show.stingers.find((entry) => entry.id === cue.stinger);
  if (stinger) parts.unshift(`Stinger ${DryFlyStinger.name(stinger)}`);
  return parts.join(". ") || "Does nothing yet";
}

function renderCues() {
  const next = show.cues[show.standby];
  const loaded = show.cart.find((item) => item.id === show.loaded);
  $("#standby-name").textContent = loaded ? `Loaded: ${headline(loaded)}` : next ? next.name : "End of the list";
  $("#go").disabled = !next && !loaded;
  $("#to-top").hidden = Boolean(next) || !show.cues.length; // the list has run: offer to start it again
  $("#cue-list").replaceChildren(
    ...show.cues.map((cue, index) => {
      const row = document.createElement("li");
      // a cue taking a graphic whose file is missing fires without it
      const missing = cue.actions.some((action) => action.do === "take" && show.cart.find((item) => item.id === action.item)?.missing);
      row.className = "item cue" + (index === show.standby ? " next" : "") + (index < show.standby ? " fired" : "") + (missing ? " missing" : "");
      row.setAttribute("aria-current", String(cue.id === selectedCue));
      draggable(row, index, show.cues);
      row.innerHTML = `<span class="key"></span><div class="what"><strong></strong><span></span></div><span class="follow"></span><button class="take"></button>`;
      row.querySelector(".key").textContent = String(index + 1);
      row.querySelector("strong").textContent = cue.name + (cue.wait > 0 ? `  (after ${cue.wait} s)` : "");
      row.querySelector(".what span").textContent = (missing ? `${MISSING} · ` : "") + cueSummary(cue);
      row.querySelector(".follow").textContent = cue.next === "go" ? "" : NEXT_LABELS[cue.next];
      const fire = row.querySelector(".take");
      fire.textContent = "Fire";
      fire.title = "Fire this cue now, out of order. GO still fires the next cue.";
      fire.setAttribute("aria-label", `Fire ${cue.name}`);
      fire.addEventListener("click", (event) => (event.stopPropagation(), window.dryfly.fireCue(cue.id)));
      row.addEventListener("click", () => ((selectedCue = cue.id), (outputOpen = zonesOpen = projectOpen = false), render()));
      return row;
    }),
  );
}

function renderEditor() {
  const cue = view === "cues" ? selectedCueEntry() : null;
  const item = view === "graphics" ? selectedItem() : null;
  const stinger = view === "stingers" ? show.stingers.find((entry) => entry.id === selectedStinger) : null;
  $("#output-open").setAttribute("aria-pressed", String(outputOpen));
  $("#output-form").hidden = !outputOpen;
  $("#zones-open").setAttribute("aria-pressed", String(zonesOpen));
  $("#zones-form").hidden = true;
  $("#project-name").textContent = show.project ?? "Untitled project";
  $("#project-open").setAttribute("aria-pressed", String(projectOpen));
  $("#project-form").hidden = !projectOpen;
  const others = ["#editor-empty", "#editor-form", "#cue-form", "#show-form", "#stinger-form", "#switcher-form", "#sound-form"];
  if (projectOpen) {
    for (const id of others) $(id).hidden = true;
    return;
  }
  if (outputOpen) {
    for (const id of others) $(id).hidden = true;
    $("#output-enabled").checked = Boolean(show.ultrastudio);
    if (document.activeElement !== $("#sound-offset")) $("#sound-offset").value = show.soundOffset || "";
    $("#output-status").textContent = show.ultrastudio ? show.ultrastudioState?.text ?? "" : "Off. OBS can use the UltraStudio.";
    $("#output-status").classList.toggle("waiting", show.ultrastudioState?.state === "error");
    return;
  }
  if (zonesOpen) {
    for (const id of others) $(id).hidden = true;
    $("#zones-form").hidden = false;
    return renderZones();
  }
  if (view === "stingers") {
    for (const id of others) $(id).hidden = true;
    const switcher = !stinger && switcherOpen;
    $("#switcher-form").hidden = !switcher;
    $("#stinger-form").hidden = !stinger;
    $("#editor-empty").hidden = Boolean(stinger || switcher);
    $("#editor-empty").textContent = "Pick a stinger to edit it.";
    if (switcher) renderSwitcher();
    if (stinger) renderStingerEditor(stinger);
    return;
  }
  $("#stinger-form").hidden = $("#switcher-form").hidden = true;
  const sound = view === "sounds" ? show.sounds.find((entry) => entry.id === selectedSound) : null;
  $("#sound-form").hidden = !sound;
  if (view === "sounds") {
    for (const id of ["#editor-form", "#cue-form", "#show-form"]) $(id).hidden = true;
    $("#editor-empty").hidden = Boolean(sound);
    $("#editor-empty").textContent = "Pick a sound to edit it.";
    if (sound && document.activeElement !== $("#sound-name")) $("#sound-name").value = sound.name;
    if (sound) showLink($("#sound-link"), sound.file, sound.missing);
    if (sound && document.activeElement !== $("#sound-volume")) $("#sound-volume").value = sound.volume ?? "";
    return;
  }
  const showForm = view === "graphics" && !item && showThemeOpen;
  $("#show-form").hidden = !showForm;
  if (showForm) {
    $("#show-theme").value = show.theme.theme;
    markTile($("#show-themes"), show.theme.theme);
    const sample = { type: "lower", fields: LTE.defaults("lower") };
    paletteChips($("#show-palettes"), show.theme.theme, show.theme.palette, (index) => setShowTheme(show.theme.theme, index), (palette) => ({ ...sample, theme: show.theme.theme, palette }));
    const own = ownThemes();
    $("#show-apply").hidden = !(askApply && own.length);
    $("#show-apply-text").textContent = `${own.length === 1 ? "1 graphic has its" : `${own.length} graphics have their`} own theme. Use the show theme for all of them too?`;
    renderOwnTheme(ownTheme());
  }
  $("#editor-empty").hidden = Boolean(item || cue || showForm);
  $("#editor-empty").textContent = view === "graphics" ? "Pick a graphic to edit it." : "Pick a cue to edit it.";
  $("#editor-form").hidden = !item;
  if (!item?.presentation) renderDeckNav(null); // its deck copies stop running
  $("#cue-form").hidden = !cue;
  if (cue) return renderCueEditor(cue);
  if (!item) return;
  if (document.activeElement !== $("#hold")) $("#hold").value = item.hold > 0 ? item.hold : "";
  for (const key of ["x", "y", "size"]) if (document.activeElement !== $(`#${key}`)) $(`#${key}`).value = item[key] ?? "";
  for (const key of DryFlyShow.TUNING) if (document.activeElement !== $(`#${key}`)) $(`#${key}`).value = item[key] ?? "";
  $("#editor-title").textContent = kindName(item);
  const hint = $("#editor-hint");
  hint.classList.toggle("waiting", waiting(item));
  hint.textContent = waiting(item)
    ? "Edits are waiting. Press Update to put them on air."
    : item.live ? "On air." : "Edits go on air when you take it.";

  $("#theme-controls").hidden = !themed(item);
  $("#font-sizes").hidden = !themed(item); // looks set theirs with @number controls
  $("#video-controls").hidden = !item.video;
  $("#presentation-controls").hidden = !item.presentation;
  $("#model-controls").hidden = !item.model;
  if (item.model) renderModelEditor(item);
  $("#ograf-steps").hidden = !(item.ograf && DryFlyShow.stepped(item));
  $("#ograf-step").textContent = item.ograf ? DryFlyShow.stepText(item) : "";
  $("#ograf-previous").disabled = !item.at;
  $("#ograf-next").disabled = item.ograf?.steps > 0 && (item.at ?? 0) >= item.ograf.steps - 1;
  $("#presentation-step").textContent = item.presentation ? DryFlyShow.stepText(item) : "";
  renderDeckNav(item);
  // The slides' zones; a presentation on air moves at once, with the zone's animation
  if (item.presentation) $("#presentation-zone").replaceChildren(segmented(show.zones.map((zone) => [zone.id, zone.name || "Unnamed"]), item.zone ?? "full", (id) => edit((target) => (target.zone = id))));
  $("#presentation-fonts").hidden = !item.fontsMissing?.length;
  $("#presentation-fonts-text").textContent = item.fontsMissing?.length ? `Uses fonts from the internet that aren't downloaded: ${item.fontsMissing.join(", ")}. On air they show as a fallback font.` : "";
  $("#media-link").hidden = !(item.image || item.video || item.presentation || item.model || item.ograf);
  if (item.presentation || item.model || item.ograf) showLink($("#media-link"), item.path, item.missing);
  else if (item.image || item.video) showLink($("#media-link"), item.path ?? (item.video ? `Dryfly's copy (videos/${item.video})` : `Dryfly's copy (images/${item.image})`), item.missing);
  if (item.video) renderVideoEditor(item);
  if (themed(item)) {
    $("#theme").options[0].textContent = `Show theme (${LTE.THEMES[show.theme.theme].name})`;
    $("#theme").value = item.theme ?? "";
    $("#palettes-field").hidden = !item.theme; // following the show theme means its colours too
    markTile($("#themes"), item.theme);
    if (item.theme) paletteChips($("#palettes"), item.theme, item.palette, (index) => edit((target) => (target.palette = index)), (palette) => ({ type: item.type, fields: item.fields, theme: item.theme, palette }));
  }

  renderSheet(item);

  const box = $("#editor-fields");
  // Rebuilt only for another graphic, or when a custom position is added, removed or picked, so typing keeps its place
  const key = JSON.stringify([view, item.id, (show.positions ?? []).map((p) => p.id), show.positions?.some((p) => p.id === item.fields.align) && item.fields.align, Object.keys(item.sheet?.columns ?? {}).map((k) => [k, item.fields[k]])]);
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.replaceChildren(...fieldsFor(item).map((field) => fieldControl(item, field)));
}

// ---------- spreadsheet data ----------
// A graphic's text can come from a row of a CSV file (src/sheet.js). The app reads the file again whenever it's saved.

/** The fields a spreadsheet can fill: typed text and numbers, not choices or colours. */
const sheetFields = (item) => (item.image || item.video || item.presentation || item.model ? [] : fieldsFor(item).filter((field) => !field.kind || field.kind === "area" || field.kind === "num"));
function renderSheet(item) {
  const fields = sheetFields(item);
  $("#sheet").hidden = !fields.length;
  const { sheet } = item;
  const table = sheet && tables[sheet.path];
  $("#sheet-link").textContent = sheet ? "Change file…" : "Fill from a spreadsheet…";
  $("#sheet-unlink").hidden = $("#sheet-file").hidden = !sheet;
  $("#sheet-form").hidden = !table?.rows;
  const row = table?.rows ? DryFlySheet.rowOf(sheet, table) : -1;
  const lost = table?.rows ? Object.values(sheet.columns).filter((heading) => !table.headings.includes(heading)) : [];
  const problem = table?.error ?? (!table?.rows ? "" : row < 0 ? `"${sheet.key}" isn't in the file any more. The graphic keeps its text; pick another row.` : lost.length ? `The file has no ${lost.join(" or ")} column any more, so that text stays as it is.` : "");
  $("#sheet-problem").textContent = problem;
  $("#sheet-problem").hidden = !problem;
  if (sheet) $("#sheet-file").textContent = sheet.path;
  if (!table?.rows) return;
  if (document.activeElement !== $("#sheet-row")) {
    $("#sheet-row").replaceChildren(...table.rows.map((cells, i) => new Option(`${i + 1}. ${cells.filter(Boolean).slice(0, 2).join(" · ")}`, i)));
    $("#sheet-row").value = row;
  }
  const key = JSON.stringify([item.id, table.headings, sheet.columns]); // built again only when it changes, so an open menu stays open
  if ($("#sheet-columns").dataset.key !== key) $("#sheet-columns").dataset.key = key, $("#sheet-columns").replaceChildren(
    ...fields.map((field) => labelled(field.label, choose([["", "Typed here"], ...table.headings.map((name) => [name, name])], sheet.columns[field.k], (heading) => editSheet((target) => (heading ? (target.columns[field.k] = heading) : delete target.columns[field.k]))))),
  );
  $("#sheet-auto").checked = Boolean(sheet.auto);
  const others = table.rows.length - 1;
  $("#sheet-all").hidden = others < 1;
  $("#sheet-all").textContent = `Add a graphic for ${others === 1 ? "the other row" : `each of the other ${others} rows`}`;
}
/** Changes how the selected graphic uses its spreadsheet, and fills it again. */
function editSheet(change) {
  edit((item) => {
    change(item.sheet);
    DryFlySheet.fill(item, tables[item.sheet.path]);
  });
}
const useRow = (sheet, row) => Object.assign(sheet, { row, key: tables[sheet.path].rows[row][0], count: tables[sheet.path].rows.length });
$("#sheet-link").addEventListener("click", async () => {
  const item = selectedItem();
  const found = await window.dryfly.pickTable();
  if (!found || !item) return;
  tables = found.tables;
  const table = tables[found.path];
  if (table.error) return alert(`Can't use ${found.path.split("/").pop()}. ${table.error}`);
  select(item.id); // another one may have been picked while the file was
  edit((target) => {
    const kept = target.sheet && Object.values(target.sheet.columns).every((heading) => table.headings.includes(heading));
    target.sheet = { ...target.sheet, path: found.path, columns: kept ? target.sheet.columns : DryFlySheet.match(sheetFields(target), table) };
    if (!kept || DryFlySheet.rowOf(target.sheet, table) < 0) useRow(target.sheet, 0);
    DryFlySheet.fill(target, table);
  });
});
$("#sheet-unlink").addEventListener("click", () => edit((item) => delete item.sheet)); // its text stays
$("#sheet-row").addEventListener("change", (event) => editSheet((sheet) => useRow(sheet, Number(event.target.value))));
$("#sheet-auto").addEventListener("change", (event) => editSheet((sheet) => (sheet.auto = event.target.checked)));
$("#sheet-all").addEventListener("click", () => {
  const item = selectedItem();
  const table = tables[item.sheet.path];
  const own = DryFlySheet.rowOf(item.sheet, table);
  const others = table.rows.flatMap((_, row) => {
    if (row === own) return [];
    const copy = { ...structuredClone(item), id: newId(), live: false, air: undefined };
    useRow(copy.sheet, row);
    DryFlySheet.fill(copy, table);
    return [copy];
  });
  show.cart.splice(show.cart.indexOf(item) + 1, 0, ...others);
  save();
});
window.dryfly.onTables((next) => {
  tables = next;
  save(true); // names in the list, and in Companion, follow the new text
});

// ---------- slides zones ----------

const ZONE_KEYS = { full: "f", left: "l", right: "r", corner: "c", off: "o" }; // keys for the zones every show starts with
const STYLES = [["slide", "Slide"], ["scale", "Scale"], ["fade", "Fade"], ["cut", "Cut"]];
const EASINGS = [["cubic-bezier(0.2, 0.7, 0.2, 1)", "Smooth"], ["ease-in-out", "Ease in and out"], ["ease-out", "Ease out"], ["linear", "Linear"]];

/** A small labelled control for the zone and animation cards. */
function labelled(caption, control) {
  const wrap = document.createElement("label");
  wrap.append(Object.assign(document.createElement("span"), { textContent: caption }), control);
  return wrap;
}
function textInput(type, value, onInput) {
  const input = Object.assign(document.createElement("input"), { type, value: value ?? "" });
  if (type === "number") input.step = "any";
  input.addEventListener("input", () => onInput(type === "number" ? Number(input.value) || 0 : input.value));
  return input;
}
function choose(options, value, onChange) {
  const select = document.createElement("select");
  select.replaceChildren(...options.map(([v, text]) => new Option(text, v)));
  select.value = value ?? "";
  select.addEventListener("change", () => onChange(select.value));
  return select;
}
function removeButton(onClick) {
  const button = Object.assign(document.createElement("button"), { type: "button", className: "quiet danger", textContent: "Remove" });
  button.addEventListener("click", onClick);
  return button;
}
const editEntry = (list, id, change) => {
  const entry = show[list].find((e) => e.id === id);
  if (entry) change(entry), save();
};

const scaleOf = (zone) => Math.round((zone.width / 1920) * 1000) / 10;
function zoneCard(zone) {
  const edit = (change) => editEntry("zones", zone.id, change);
  const card = Object.assign(document.createElement("div"), { className: "zone" });
  const place = Object.assign(document.createElement("div"), { className: "zone-row four" });
  card.dataset.zone = zone.id;
  for (const [k, caption] of [["x", "X"], ["y", "Y"], ["width", "Width"]]) {
    const input = textInput("number", zone[k], (v) => edit((z) => (z[k] = v)));
    input.dataset.k = k;
    place.append(labelled(caption, input));
  }
  // Scale is the width as a percent of the program's; changing it keeps the slides' middle where it is
  const scale = textInput("number", scaleOf(zone), (v) =>
    edit((z) => {
      const width = (1920 * Math.max(1, v)) / 100;
      const tenth = (n) => Math.round(n * 10) / 10;
      Object.assign(z, { x: tenth(z.x + (z.width - width) / 2), y: tenth(z.y + ((z.width - width) * 9) / 16 / 2), width });
    }),
  );
  scale.dataset.k = "scale";
  place.append(labelled("Scale %", scale));
  const hidden = Object.assign(document.createElement("input"), { type: "checkbox", checked: Boolean(zone.hidden) });
  hidden.addEventListener("change", () => edit((z) => (z.hidden = hidden.checked)));
  const more = Object.assign(document.createElement("div"), { className: "zone-row" });
  more.append(
    labelled("Animation", choose(show.animations.map((a) => [a.id, a.name]), zone.animation, (v) => edit((z) => (z.animation = v)))),
    Object.assign(labelled("Hidden", hidden), { className: "check" }),
    removeButton(() => {
      show.zones = show.zones.filter((z) => z.id !== zone.id);
      for (const cue of show.cues) if (cue.slides === zone.id) cue.slides = null;
      save();
    }),
  );
  card.append(labelled("Name", textInput("text", zone.name, (v) => edit((z) => (z.name = v)))), place, more);
  return card;
}

function animationCard(animation) {
  const edit = (change) => editEntry("animations", animation.id, change);
  const card = Object.assign(document.createElement("div"), { className: "zone" });
  const row = Object.assign(document.createElement("div"), { className: "zone-row" });
  row.append(
    labelled("Style", choose(STYLES, animation.style, (v) => edit((a) => (a.style = v)))),
    labelled("Seconds", textInput("number", animation.duration, (v) => edit((a) => (a.duration = Math.max(0, v))))),
    labelled("Easing", choose(EASINGS, animation.easing, (v) => edit((a) => (a.easing = v)))),
  );
  const remove = removeButton(() => {
    show.animations = show.animations.filter((a) => a.id !== animation.id);
    for (const cue of show.cues) if (cue.animation === animation.id) cue.animation = null;
    for (const zone of show.zones) if (zone.animation === animation.id) zone.animation = show.animations[0]?.id ?? null;
    save();
  });
  card.append(labelled("Name", textInput("text", animation.name, (v) => edit((a) => (a.name = v)))), row, remove);
  return card;
}

/** The zones and animations panel. Rebuilt only when one is added or removed, so typing keeps its place. */
function renderZones() {
  const key = JSON.stringify([show.zones.map((z) => z.id), show.animations.map((a) => a.id)]);
  if ($("#zones-form").dataset.key !== key) {
    $("#zones-form").dataset.key = key;
    $("#zone-list").replaceChildren(...show.zones.map(zoneCard));
    $("#animation-list").replaceChildren(...show.animations.map(animationCard));
  }
  // X, Y, Width and Scale change each other, so show each zone's current numbers in the fields not being typed in
  for (const zone of show.zones) {
    for (const input of $("#zone-list").querySelectorAll(`[data-zone="${zone.id}"] input[data-k]`)) {
      if (input !== document.activeElement) input.value = input.dataset.k === "scale" ? scaleOf(zone) : Math.round(zone[input.dataset.k] * 10) / 10;
    }
  }
  // a renamed animation, in each zone's list
  for (const option of $("#zone-list").querySelectorAll("option")) option.textContent = show.animations.find((a) => a.id === option.value)?.name ?? "";
}

// ---------- stingers ----------

const SWITCHER_STATUS = {
  off: "No switcher set. Stingers play without cutting, for trying looks out.",
  connecting: "Connecting…",
  connected: "Connected. Stingers cut this switcher.",
  lost: "Can't reach the switcher. Stingers won't play until it's back, since nothing would cut under them.",
};
function renderSwitcher() {
  if (document.activeElement !== $("#switcher-address")) $("#switcher-address").value = show.switcher.address;
  if (document.activeElement !== $("#switcher-offset")) $("#switcher-offset").value = show.switcher.offset || "";
  $("#switcher-status").textContent = SWITCHER_STATUS[show.switcherState] ?? "";
  $("#switcher-status").classList.toggle("waiting", show.switcherState === "lost");
  // The switcher's keys once connected; the chosen one stays listed while it isn't
  const keys = show.keyState?.keys ?? [];
  const chosen = show.switcher.key ?? "";
  const options = [["", "Not watched"], ...keys.map((key) => [key.id, key.name]), ...(chosen && !keys.some((key) => key.id === chosen) ? [[chosen, `${chosen} (not connected)`]] : [])];
  if (JSON.stringify(options) !== $("#switcher-key").dataset.options) {
    $("#switcher-key").replaceChildren(...options.map(([id, name]) => new Option(name, id)));
    $("#switcher-key").dataset.options = JSON.stringify(options);
  }
  $("#switcher-key").value = chosen;
  const onAir = show.keyState?.onAir;
  $("#switcher-key-status").textContent = !chosen
    ? "The ATEM key with Dryfly's fill and key. Dryfly warns when graphics are up but this key is off air."
    : onAir === true ? "On air." : onAir === false ? "Off air: graphics Dryfly takes won't be on the program." : "Waiting for the switcher.";
  $("#switcher-key-status").classList.toggle("waiting", onAir === false);
}

/** A frame from the middle of the stinger, small. Redrawn once its fonts arrive. */
const stingerThumbs = new Map();
function drawStingerThumb(canvas, stinger) {
  const ratio = devicePixelRatio || 1;
  canvas.width = 112 * ratio;
  canvas.height = 63 * ratio;
  if (stinger.videoFile) return drawVideoStingerThumb(canvas, stinger);
  const s = DryFlyStinger.settings(stinger);
  const key = JSON.stringify([s.theme, s.variant, s.preset, s.head, s.sub, s.tag]);
  if (!stingerThumbs.has(key)) {
    const full = Object.assign(document.createElement("canvas"), { width: 480, height: 270 });
    keep(stingerThumbs, key, full);
    const draw = () => Stinger50.renderStinger(full.getContext("2d"), 0.25, Math.round(DryFlyStinger.timing(stinger).cutFrame * 0.8), s);
    draw();
    Promise.all(DryFlyStinger.fontSpecs(s).map((f) => document.fonts.load(f).catch(() => {}))).then(() => (draw(), render()));
  }
  canvas.getContext("2d").drawImage(stingerThumbs.get(key), 0, 0, canvas.width, canvas.height);
}

/** A video stinger's frame at its cut, where it covers the screen. Redrawn once the frame is there. */
function drawVideoStingerThumb(canvas, stinger) {
  const key = `${stinger.videoFile}\n${stinger.cut}`;
  if (!stingerThumbs.has(key)) {
    const video = Object.assign(document.createElement("video"), { muted: true, preload: "auto", src: fileUrl(stinger.videoFile) });
    video.onloadeddata = () => (video.currentTime = stinger.cut ?? 0);
    video.onseeked = () => ((video.ready = true), render());
    keep(stingerThumbs, key, video);
  }
  const video = stingerThumbs.get(key);
  if (!video.ready) return;
  const fit = Math.min(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
  const [w, h] = [video.videoWidth * fit, video.videoHeight * fit];
  canvas.getContext("2d").drawImage(video, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
}

let noteTimer;
function note(text) {
  $("#stinger-note").textContent = text;
  $("#stinger-note").hidden = !text;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => ($("#stinger-note").hidden = true), 6000);
}

function renderStingers() {
  const playingId = show.playing && Date.now() < show.playing.endsAt ? show.playing.id : null;
  $("#stinger-list").replaceChildren(
    ...show.stingers.map((stinger, index) => {
      const row = document.createElement("li");
      row.className = "item" + (stinger.id === playingId ? " live" : "") + (stinger.missing ? " missing" : "");
      row.setAttribute("aria-current", String(stinger.id === selectedStinger));
      draggable(row, index, show.stingers);
      row.innerHTML = `<span class="key"></span><canvas class="thumb" aria-hidden="true"></canvas><div class="what"><strong></strong><span></span></div><span class="slot"></span><button class="take"></button>`;
      row.querySelector(".key").textContent = String(index + 1);
      drawStingerThumb(row.querySelector(".thumb"), stinger);
      const look = Stinger50.THEMES[stinger.look];
      row.querySelector("strong").textContent = DryFlyStinger.name(stinger);
      const kind = stinger.videoFile ? `${stinger.missing ? `${MISSING} · ` : ""}Video` : stinger.custom ? "Made with Claude" : `${look.name}, ${look.variants[stinger.variation]?.name ?? ""}`;
      row.querySelector(".what span").textContent = `${kind}, ${(stinger.length ?? 0).toFixed(1)} s`;
      const play = row.querySelector(".take");
      play.textContent = "Play";
      play.setAttribute("aria-label", `Play ${DryFlyStinger.name(stinger)}`);
      play.addEventListener("click", async (event) => {
        event.stopPropagation();
        const result = await window.dryfly.playStinger(stinger.id);
        note(result?.error ?? "");
      });
      row.addEventListener("click", () => ((selectedStinger = stinger.id), (outputOpen = zonesOpen = projectOpen = false), render()));
      return row;
    }),
  );
}

function renderStingerEditor(stinger) {
  $("#stinger-video-fields").hidden = !stinger.videoFile;
  $("#stinger-look-fields").hidden = Boolean(stinger.videoFile);
  renderStingerSound(stinger);
  const { length, cutAt } = DryFlyStinger.timing(stinger);
  if (stinger.videoFile) {
    if (document.activeElement !== $("#stinger-name")) $("#stinger-name").value = stinger.name ?? "";
    if (document.activeElement !== $("#stinger-cut")) $("#stinger-cut").value = Number(cutAt.toFixed(3));
    $("#stinger-cut").max = length;
    showLink($("#stinger-video-link"), stinger.videoFile, stinger.missing);
    const preview = $("#stinger-preview");
    if (preview.dataset.file !== stinger.videoFile) {
      preview.dataset.file = stinger.videoFile;
      preview.src = fileUrl(stinger.videoFile);
      preview.onloadeddata = () => (preview.currentTime = DryFlyStinger.timing(selectedStingerEntry() ?? stinger).cutAt);
    }
    $("#stinger-hint").textContent = `Runs ${length.toFixed(1)} s. Dryfly cuts the switcher at ${cutAt.toFixed(2)} s, the frame you picked.`;
    return;
  }
  // Claude's stingers have their own look and colours: only their words change here
  for (const id of ["#stinger-look", "#stinger-variation", "#stinger-colours"]) $(id).closest(".field").hidden = Boolean(stinger.custom);
  for (const k of ["head", "sub", "tag"]) if (document.activeElement !== $(`#stinger-${k}`)) $(`#stinger-${k}`).value = stinger[k] ?? "";
  if (stinger.custom) return ($("#stinger-hint").textContent = `Made with Claude. Runs ${length.toFixed(1)} s. Dryfly cuts the switcher at ${cutAt.toFixed(2)} s, while it covers the screen.`);
  const look = Stinger50.THEMES[stinger.look];
  $("#stinger-look").value = String(stinger.look);
  const variations = look.variants.map((v, index) => new Option(v.name, index));
  if ($("#stinger-variation").dataset.look !== String(stinger.look)) $("#stinger-variation").replaceChildren(...variations), ($("#stinger-variation").dataset.look = stinger.look);
  $("#stinger-variation").value = String(stinger.variation);
  const key = `${stinger.look}:${stinger.colours}`;
  if ($("#stinger-colours").dataset.for !== key) {
    $("#stinger-colours").dataset.for = key;
    $("#stinger-colours").replaceChildren(
      ...look.presets.map((preset, index) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.setAttribute("role", "radio");
        chip.setAttribute("aria-checked", String(index === stinger.colours));
        const swatch = Object.assign(document.createElement("span"), { className: "swatch" });
        for (const colour of [preset.bg, preset.c1, preset.c2]) {
          const dot = document.createElement("i");
          dot.style.background = colour;
          swatch.append(dot);
        }
        chip.append(swatch, preset.name);
        chip.addEventListener("click", () => editStinger((target) => (target.colours = index)));
        return chip;
      }),
    );
  }
  $("#stinger-hint").textContent = `Runs ${length.toFixed(1)} s. Dryfly cuts the switcher at ${cutAt.toFixed(2)} s, while it covers the screen.`;
}

function renderStingerSound(stinger) {
  $("#stinger-sound").value = stinger.soundFile ? "file" : stinger.sound ?? "";
  $("#stinger-sound-link").hidden = !stinger.soundFile;
  if (stinger.soundFile) showLink($("#stinger-sound-link"), stinger.soundFile, stinger.missing);
  if (document.activeElement !== $("#stinger-volume")) $("#stinger-volume").value = stinger.soundVolume ?? "";
  $("#stinger-volume").disabled = !stinger.soundFile && !stinger.sound;
}

const selectedStingerEntry = () => show.stingers.find((entry) => entry.id === selectedStinger);
function editStinger(change) {
  const stinger = show.stingers.find((entry) => entry.id === selectedStinger);
  if (!stinger) return;
  change(stinger);
  save();
}

function addStinger() {
  const { index } = DryFlyStinger.LOOKS[0];
  const sample = Stinger50.THEMES[index].sample;
  const stinger = { id: newId(), look: index, variation: 0, colours: 0, head: sample.head, sub: sample.sub, tag: sample.tag, sound: Stinger50.THEMES[index].id };
  show.stingers.push(stinger);
  selectedStinger = stinger.id;
  switcherOpen = false;
  save();
}

// ---------- sounds ----------

/** Plays a sound out of this Mac, or stops it if it's playing. Several can play at once. */
function toggleSound(sound) {
  if (sounding.has(sound.id)) return stopSound(sound.id);
  const audio = new Audio(fileUrl(sound.file));
  audio.volume = (sound.volume ?? 100) / 100;
  audio.addEventListener("ended", () => stopSound(sound.id));
  audio.addEventListener("error", () => (stopSound(sound.id), alert(`Couldn't play ${sound.name}: its file is missing or isn't a sound this Mac can play.`)));
  sounding.set(sound.id, audio);
  audio.play().catch(() => {}); // a failed play shows through the error event
  render();
}
function stopSound(id) {
  sounding.get(id)?.pause();
  sounding.delete(id);
  render();
}
const stopSounds = () => (stopStingerSound(), [...sounding.keys()].forEach(stopSound));

// Stinger sounds, decoded ahead so each can start on its stinger's first frame. Web Audio, not <audio>: it starts
// on the audio clock at a set time, where play() lands whenever the output gets to it.
const audioOut = new AudioContext();
const stingerBuffers = new Map(); // bundled sound or file → its decoded sound
let stingerSound = null; // { startAt, source } for the stinger playing now
function stingerBuffer(stinger) {
  if (stinger.missing || !(stinger.soundFile || stinger.sound)) return null;
  const key = stinger.soundFile ?? stinger.sound;
  if (!stingerBuffers.has(key)) {
    const loading = window.dryfly.stingerSound(stinger.id).then((data) => (data ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : Promise.reject()));
    stingerBuffers.set(key, loading.then((data) => audioOut.decodeAudioData(data)).catch(() => (stingerBuffers.delete(key), null)));
  }
  return stingerBuffers.get(key);
}
/** A time on the clock (ms since 1970) on the audio clock, by when sound reaches the speakers; before any output, by the clock now. */
function audioTime(ms) {
  const stamp = audioOut.getOutputTimestamp();
  return stamp.performanceTime ? stamp.contextTime + (ms - performance.timeOrigin - stamp.performanceTime) / 1000 : audioOut.currentTime + (ms - Date.now()) / 1000;
}
const soundOffset = () => Number(show.soundOffset) || 0; // ms the sound waits for its picture to reach air
/** Starts the playing stinger's sound so it reaches the speakers as its first frame draws (show.playing.startAt). */
function soundStinger() {
  for (const stinger of show.stingers) stingerBuffer(stinger);
  const playing = show.playing;
  if (!playing || playing.startAt === stingerSound?.startAt || Date.now() > playing.endsAt) return;
  const stinger = show.stingers.find((entry) => entry.id === playing.id);
  const mine = (stingerSound = { startAt: playing.startAt, source: null });
  stinger && stingerBuffer(stinger)?.then((buffer) => {
    if (!buffer || stingerSound !== mine) return; // stopped while it loaded
    const source = new AudioBufferSourceNode(audioOut, { buffer });
    source.connect(new GainNode(audioOut, { gain: (stinger.soundVolume ?? 70) / 100 })).connect(audioOut.destination);
    const at = audioTime(playing.startAt + soundOffset());
    source.start(Math.max(0, at), Math.max(0, audioOut.currentTime - at)); // loaded late: in step from where it should be
    mine.source = source;
  });
}
const stopStingerSound = () => stingerSound && (stingerSound.source?.stop(), (stingerSound = { startAt: stingerSound.startAt }));

function renderSounds() {
  $("#sound-list").replaceChildren(
    ...show.sounds.map((sound, index) => {
      const row = document.createElement("li");
      row.className = "item sound" + (sounding.has(sound.id) ? " live" : "") + (sound.missing ? " missing" : "");
      row.setAttribute("aria-current", String(sound.id === selectedSound));
      draggable(row, index, show.sounds);
      row.innerHTML = `<span class="key"></span><div class="what"><strong></strong><span></span></div><button class="take"></button>`;
      row.querySelector(".key").textContent = String(index + 1);
      row.querySelector("strong").textContent = sound.name || "Unnamed";
      row.querySelector(".what span").textContent = (sound.missing ? `${MISSING} · ` : "") + `Volume ${sound.volume ?? 100}%`;
      const play = row.querySelector(".take");
      play.textContent = sounding.has(sound.id) ? "Stop" : "Play";
      play.setAttribute("aria-label", `${play.textContent} ${sound.name}`);
      play.addEventListener("click", (event) => (event.stopPropagation(), toggleSound(sound)));
      row.addEventListener("click", () => ((selectedSound = sound.id), (outputOpen = zonesOpen = projectOpen = false), render()));
      return row;
    }),
  );
}

function editSound(change) {
  const sound = show.sounds.find((entry) => entry.id === selectedSound);
  if (sound) change(sound), save();
}

/** Colour choices for a theme, each previewing `cfg(palette)`. */
function paletteChips(container, theme, current, onPick, cfg) {
  const palettes = LTE.THEMES[theme].pals ?? [{ n: "Default" }];
  const key = JSON.stringify([theme, current, palettes.map((palette) => palette.n)]); // a theme of the show's own can be renamed
  if (container.dataset.for === key) return;
  container.dataset.for = key;
  container.replaceChildren(
    ...palettes.map((palette, index) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.setAttribute("role", "radio");
      chip.setAttribute("aria-checked", String(index === current));
      const canvas = Object.assign(document.createElement("canvas"), { className: "preview" });
      canvas.setAttribute("aria-hidden", "true");
      preview(canvas, () => cfg(index));
      chip.append(canvas, palette.n);
      chip.addEventListener("click", () => onPick(index));
      return chip;
    }),
  );
}

/**
 * Puts a hex box after a colour picker, kept in step both ways: typing a hex colour (#rrggbb or #rgb, # optional)
 * sets the picker as if it were picked, so it saves and previews the same way.
 */
function withHex(picker) {
  const hex = Object.assign(document.createElement("input"), { type: "text", className: "hex", spellcheck: false, maxLength: 7, value: picker.value });
  hex.setAttribute("aria-label", "Hex colour");
  hex.addEventListener("input", (event) => {
    event.stopPropagation(); // only the picker's own input event counts as the edit
    const digits = hex.value.trim().replace(/^#/, "");
    if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(digits)) return hex.classList.add("invalid");
    hex.classList.remove("invalid");
    picker.value = `#${digits.length === 3 ? [...digits].map((d) => d + d).join("") : digits}`.toLowerCase();
    picker.dispatchEvent(new Event("input", { bubbles: true }));
  });
  hex.addEventListener("blur", () => ((hex.value = picker.value), hex.classList.remove("invalid")));
  picker.addEventListener("input", () => document.activeElement !== hex && (hex.value = picker.value));
  picker.after(hex);
}
/** Brings each hex box up to date with its picker, which render sets without an input event. */
const syncHex = () => document.querySelectorAll("input.hex").forEach((hex) => document.activeElement !== hex && (hex.value = hex.previousElementSibling.value));

function segmented(options, current, onPick) {
  const group = document.createElement("div");
  group.className = "segmented";
  group.setAttribute("role", "radiogroup");
  for (const [value, text] of options) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", String(value === current));
    button.textContent = text;
    button.addEventListener("click", () => onPick(value));
    group.append(button);
  }
  return group;
}

function renderCueEditor(cue) {
  $("#cue-stinger").replaceChildren(new Option("None", ""), ...show.stingers.map((stinger) => new Option(DryFlyStinger.name(stinger), stinger.id)));
  $("#cue-stinger").value = cue.stinger ?? "";
  if (document.activeElement !== $("#cue-name")) $("#cue-name").value = cue.name;
  if (document.activeElement !== $("#cue-wait")) $("#cue-wait").value = cue.wait > 0 ? cue.wait : "";
  $("#cue-slides").replaceChildren(new Option("Leave where they are", ""), ...show.zones.map((zone) => new Option(zone.name, zone.id)));
  $("#cue-slides").value = cue.slides ?? "";
  $("#cue-animation-field").hidden = !cue.slides;
  $("#cue-animation").replaceChildren(new Option("The zone's own", ""), ...show.animations.map((a) => new Option(a.name, a.id)));
  $("#cue-animation").value = cue.animation ?? "";
  $("#cue-standby").disabled = show.cues[show.standby]?.id === cue.id;

  // Every graphic, each set to leave alone, take or clear in this cue
  $("#cue-actions").replaceChildren(
    ...show.cart.map((item) => {
      const action = cue.actions.find((a) => a.item === item.id);
      const row = document.createElement("div");
      row.className = "cue-action";
      const name = document.createElement("span");
      name.textContent = headline(item);
      name.title = `${headline(item)} (${kindName(item)})`;
      row.append(
        name,
        segmented([["", "None"], ["take", "Take"], ...(DryFlyShow.stepped(item) ? [["next", "Next step"]] : []), ["clear", "Clear"]], action?.do ?? "", (choice) =>
          editCue((target) => {
            target.actions = target.actions.filter((a) => a.item !== item.id);
            if (choice) target.actions.push({ item: item.id, do: choice });
          }),
        ),
      );
      return row;
    }),
  );

  $("#cue-next").replaceChildren(
    ...Object.entries(NEXT_LABELS).map(([value, text]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", String((cue.next ?? "go") === value));
      button.append(text, Object.assign(document.createElement("small"), { textContent: NEXT_HELP[value] }));
      button.addEventListener("click", () => editCue((target) => (target.next = value)));
      return button;
    }),
  );
}

function editCue(change) {
  const cue = selectedCueEntry();
  if (!cue) return;
  change(cue);
  save();
}

/** Records what's on air now, and where the slides are, as a new cue: the lighting-desk way to build one. */
function addCue() {
  const cue = {
    id: newId(),
    name: `Cue ${show.cues.length + 1}`,
    actions: show.cart.filter((item) => item.live).map((item) => ({ item: item.id, do: "take" })),
    slides: null,
    wait: 0,
    next: "go",
  };
  show.cues.push(cue);
  selectedCue = cue.id;
  save();
}

/** One editor control, by Overlay50's field kinds: text, area (several lines), num, seg (a few choices); or select (a menu of [value, text]). */
function fieldControl(item, field) {
  const wrap = document.createElement(field.kind === "seg" ? "div" : "label");
  wrap.className = "field";
  const caption = document.createElement("span");
  caption.textContent = field.label;
  wrap.append(caption);
  const value = item.fields[field.k] ?? field.def ?? "";

  if (field.kind === "seg") {
    const group = document.createElement("div");
    group.className = "segmented";
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-label", field.label);
    // A position field also offers the show's custom positions, shared by every graphic
    const custom = field.k === "align" ? (show.positions ?? []) : [];
    const options = [...field.opts.map((option) => [option, label(String(option))]), ...custom.map((position) => [position.id, position.name || "Unnamed"])];
    for (const [option, text] of options) {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "radio");
      button.dataset.option = option;
      button.textContent = text;
      const mark = () => group.querySelectorAll("button[role=radio]").forEach((b, i) => b.setAttribute("aria-checked", String(options[i][0] === item.fields[field.k])));
      button.addEventListener("click", () => (edit((target) => (target.fields[field.k] = option)), mark()));
      group.append(button);
      queueMicrotask(mark);
    }
    wrap.append(group);
    if (field.k === "align") {
      const add = Object.assign(document.createElement("button"), { type: "button", className: "quiet", textContent: "Add custom" });
      add.addEventListener("click", () => {
        const { theme } = themeOf(item);
        const box = (item.image || item.video) && DryFlyPlace.imageBox(item.fields.align, item.width, item.height, show.positions);
        // an image's new position starts where it is now
        const at = box ? { x: box.x, y: box.y + box.height } : DryFlyPlace.home(item.type, { ...LTE.defaults(item.type), ...item.fields }, LTE.THEMES[theme]?.gap || 0);
        const position = { id: newId(), name: `Position ${(show.positions?.length ?? 0) + 1}`, x: at.x, y: at.y };
        (show.positions ??= []).push(position);
        edit((target) => (target.fields.align = position.id));
      });
      const chosen = custom.find((position) => position.id === item.fields.align);
      wrap.append(add);
      if (chosen) wrap.append(positionCard(chosen, group.querySelector(`[data-option="${chosen.id}"]`)));
    }
    return wrap;
  }

  if (field.kind === "select") {
    wrap.append(choose(field.opts, value, (picked) => edit((target) => (target.fields[field.k] = picked))));
    return wrap;
  }

  const input = document.createElement(field.kind === "area" ? "textarea" : "input");
  if (field.kind !== "area") input.type = field.kind === "num" ? "number" : field.kind === "colour" ? "color" : "text";
  if (field.kind === "num") input.step = "any";
  if (field.ph) input.placeholder = field.ph;
  input.value = value;
  if (item.sheet?.columns[field.k]) Object.assign(input, { disabled: true, title: "From the spreadsheet: change it there, or set this field to Typed here under Spreadsheet" });
  input.addEventListener("input", () => edit((target) => (target.fields[field.k] = field.kind === "num" && input.value !== "" ? Number(input.value) : input.value)));
  wrap.append(input);
  if (field.kind === "colour") withHex(input);
  return wrap;
}

/** A custom position's name, X and Y, under the Position buttons of a graphic using it. Edits move every graphic there. */
function positionCard(position, button) {
  const edit = (change) => editEntry("positions", position.id, change);
  const card = Object.assign(document.createElement("div"), { className: "zone" });
  const row = Object.assign(document.createElement("div"), { className: "zone-row position" });
  row.append(
    labelled("Name", textInput("text", position.name, (v) => ((button.textContent = v || "Unnamed"), edit((p) => (p.name = v))))),
    labelled("X", textInput("number", position.x, (v) => edit((p) => (p.x = v)))),
    labelled("Y", textInput("number", position.y, (v) => edit((p) => (p.y = v)))),
  );
  const hint = Object.assign(document.createElement("p"), { className: "hint", textContent: "X is the graphic's left edge and Y its bottom, in pixels from the top left of the 1920 × 1080 program." });
  card.append(
    row,
    hint,
    removeButton(() => {
      show.positions = show.positions.filter((p) => p.id !== position.id);
      for (const item of show.cart) if (item.fields.align === position.id) item.fields.align = LTE.TYPES[item.type]?.fields.find((f) => f.k === "align")?.def ?? "left";
      save();
    }),
  );
  return card;
}

/** Changes the selected graphic and saves. */
function edit(change) {
  const item = selectedItem();
  if (!item) return;
  change(item);
  return save();
}

function select(id) {
  selected = id;
  outputOpen = zonesOpen = projectOpen = false;
  render();
}


function addGraphic(item) {
  item.id = newId();
  item.live = false;
  show.cart.push(item);
  selected = item.id;
  outputOpen = zonesOpen = projectOpen = false;
  requestAnimationFrame(() => $("#editor-fields input, #editor-fields textarea")?.focus());
  return save();
}

// The add menu: Overlay50's graphic types, then the looks in looks/
function openMenu(open) {
  $("#add-menu").hidden = !open;
  $("#add").setAttribute("aria-expanded", String(open));
  if (open) $("#add-menu button")?.focus();
}
function buildMenu() {
  const menu = $("#add-menu");
  const entry = (text, onPick) => {
    const button = document.createElement("button");
    button.setAttribute("role", "menuitem");
    button.textContent = text;
    button.addEventListener("click", () => (openMenu(false), onPick()));
    return button;
  };
  menu.replaceChildren(
    ...LTE.TYPE_ORDER.map((type) =>
      entry(LTE.TYPES[type].name, () => addGraphic({ type, theme: null, palette: 0, fields: LTE.defaults(type) })),
    ),
  );
  if (looks.length) {
    const caption = Object.assign(document.createElement("div"), { className: "menu-label", textContent: "Your looks" });
    menu.append(document.createElement("hr"), caption);
    for (const found of looks) menu.append(entry(label(found.name), () => addGraphic({ look: found.name, ...(found.lottie ? { lottie: true } : {}), fields: Object.fromEntries(found.fields.map((k) => [k, ""])) })));
  }
  menu.append(document.createElement("hr"), entry("Image (PNG or PDF)…", async () => {
    const { images, error } = await window.dryfly.addImages();
    // A full-size 16:9 picture fills the program; anything smaller starts in the middle
    for (const found of images) addGraphic({ image: found.image, ...(found.path ? { path: found.path } : {}), width: found.width, height: found.height, fields: { name: found.name, align: found.width >= 1280 && Math.abs(found.width / found.height - 16 / 9) < 0.02 ? "full" : "center" } });
    if (error) alert(error);
  }), entry("Video…", addVideos), entry("Presentation…", async () => {
    for (const found of await window.dryfly.addPresentations()) {
      if (found.error) {
        alert(found.error);
        continue;
      }
      await addGraphic({ ...found, at: 0, fields: { name: found.presentation } });
      readStops(found.deckKey);
      await checkFonts(selected, true);
    }
  }), entry("3D model (GLB)…", async () => {
    for (const found of await window.dryfly.addModels()) addGraphic({ model: found.model, path: found.path, from: "corner", zone: "full", spin: 20, tilt: 10, fields: { name: found.name } });
  }), entry("OGraf graphic…", async () => {
    for (const found of await window.dryfly.addOgraf()) {
      if (found.error) {
        alert(found.error);
        continue;
      }
      await addGraphic({ ...found, at: 0, fields: DryFlyOgraf.defaults(found.ograf) });
      tryOgraf(found);
    }
  }), entry("Design with Claude…", () => window.dryfly.openClaude()));
}

// ---------- 3D models ----------

/** A model's controls: the zone it grows out of and back into, the zone it sits in, and how it turns. All change on air at once. */
function renderModelEditor(item) {
  const zones = show.zones.map((zone) => [zone.id, zone.name || "Unnamed"]);
  $("#model-from").replaceChildren(segmented(zones, item.from ?? "corner", (id) => edit((target) => (target.from = id))));
  $("#model-zone").replaceChildren(segmented(zones, item.zone ?? "full", (id) => edit((target) => (target.zone = id))));
  if (document.activeElement !== $("#model-spin")) $("#model-spin").value = item.spin ?? 20;
  if (document.activeElement !== $("#model-tilt")) $("#model-tilt").value = item.tilt ?? 10;
}
$("#model-spin").addEventListener("input", (event) => edit((target) => (target.spin = Number(event.target.value) || 0)));
$("#model-tilt").addEventListener("input", (event) => edit((target) => (target.tilt = Number(event.target.value) || 0)));

// ---------- videos ----------

/** A linked video's size (fitted inside the program) and length, read here; null and an alert if it can't play. */
async function readVideo(found) {
  const video = Object.assign(document.createElement("video"), { muted: true, preload: "metadata", src: fileUrl(found.path) });
  const ok = await new Promise((done) => ((video.onloadedmetadata = () => done(video.videoWidth > 0)), (video.onerror = () => done(false))));
  if (!ok) return alert(`Couldn't play ${found.name}. Dryfly plays H.264, HEVC, VP9 and AV1 video (MP4, MOV or WebM), not ProRes.`), null;
  const fit = Math.min(1, 1920 / video.videoWidth, 1080 / video.videoHeight);
  return { video: found.video, path: found.path, width: video.videoWidth * fit, height: video.videoHeight * fit, duration: video.duration };
}

/** Adds videos, linked where they are. */
async function addVideos() {
  for (const found of await window.dryfly.addVideos()) {
    const read = await readVideo(found);
    if (!read) continue;
    const { width, height } = read;
    addGraphic({ ...read, volume: 100, lockSync: true, wayIn: "fade", wayOut: "fade", headStinger: null, tailStinger: null, fields: { name: found.name, align: width >= 1280 && Math.abs(width / height - 16 / 9) < 0.02 ? "full" : "center" } });
  }
}

/** The file a graphic or sound links to, marked when it's missing. */
function showLink(box, file, missing) {
  box.querySelector(".link-file").textContent = missing ? `${MISSING}: ${file}` : file;
  box.querySelector(".link-file").classList.toggle("danger", Boolean(missing));
}

/** Points the selected image, video or sound at a file of your choosing, after it moved or was renamed. */
async function relink(kind) {
  if (kind === "sound") {
    const [found] = await window.dryfly.addSounds(true);
    return found && editSound((sound) => (sound.file = found.file));
  }
  const item = selectedItem();
  if (item?.presentation) {
    const [found] = await window.dryfly.addPresentations(true);
    if (found?.error) return alert(found.error);
    if (!found) return;
    await edit((target) => (target.path = found.path));
    readStops(item.deckKey);
    return checkFonts(item.id, true);
  }
  if (item?.ograf) {
    const [found] = await window.dryfly.addOgraf(true);
    if (found?.error) return alert(found.error);
    if (!found) return;
    // what's typed stays, in the fields it still has
    await edit((target) => Object.assign(target, found, { fields: { ...DryFlyOgraf.defaults(found.ograf), ...target.fields } }));
    return tryOgraf(found);
  }
  if (item?.model) {
    const [found] = await window.dryfly.addModels(true);
    return found && edit((target) => Object.assign(target, { model: found.model, path: found.path }));
  }
  if (item?.video) {
    const [found] = await window.dryfly.addVideos(true);
    const read = found && (await readVideo(found));
    return read && edit((target) => Object.assign(target, read));
  }
  const { images: [found] = [], error } = await window.dryfly.addImages(true);
  if (error) alert(error);
  // a PDF comes back as a new copy in images/, with no link
  if (found) edit((target) => (delete target.path, Object.assign(target, { image: found.image, width: found.width, height: found.height }, found.path ? { path: found.path } : {})));
}

/** Loads an OGraf graphic just added out of sight, sandboxed as on the program, so one that can't work says so now, not on air. */
function tryOgraf({ ograf, deckKey }) {
  const frame = Object.assign(document.createElement("iframe"), { src: `${programOrigin}/deck/${deckKey}/__dryfly-ograf.html`, tabIndex: -1, title: "" });
  frame.sandbox = "allow-scripts";
  frame.style.cssText = "position: fixed; left: -4000px; width: 1920px; height: 1080px; border: 0";
  const done = (problem) => {
    removeEventListener("message", heard);
    clearTimeout(slow);
    frame.remove();
    if (problem) alert(`${ograf.name} didn't load, so it may show nothing on air: ${problem}`);
  };
  const heard = ({ source, data }) => {
    if (source !== frame.contentWindow) return;
    if (data?.ograf === "loaded") done();
    if (data?.ograf === "failed") done(data.message);
  };
  const slow = setTimeout(() => done("it took more than 10 seconds."), 10000);
  addEventListener("message", heard);
  frame.addEventListener("load", () => frame.contentWindow.postMessage({ ograf: "load", main: ograf.main, data: DryFlyOgraf.dataOf(ograf, {}) }, "*"));
  document.body.append(frame);
}
$("#ograf-next").addEventListener("click", () => window.dryfly.step(selected, 1));
$("#ograf-previous").addEventListener("click", () => window.dryfly.step(selected, -1));

// ---------- presentation navigator ----------
// Small copies of the selected presentation's deck, sandboxed as on the program, each told to show one stop finished:
// its previous and next step, and every slide in a grid to jump to. A grid copy only runs while it's scrolled into view.
let deckNav = null; // { key, observer, slides: [{ button, first }] } for the deck in the editor

const deckSrc = (item) => `${programOrigin}/deck/${encodeURIComponent(item.deckKey)}/index.html?output${item.fontsMissing?.length ? "&fonts=missing" : ""}`;
/** Shows a stop, [slide, build], in a .deck-thumb: told now if its deck is loaded, otherwise once it says it's ready. */
function showStop(box, stop) {
  box.stop = stop;
  box.style.visibility = stop ? "" : "hidden";
  const frame = box.firstChild;
  if (frame?.ready && stop) frame.contentWindow?.postMessage({ type: "goto", slide: stop[0], build: stop[1] }, "*");
}
function loadThumb(box, src) {
  if (box.firstChild) return;
  const frame = Object.assign(document.createElement("iframe"), { src, tabIndex: -1, title: "" });
  frame.sandbox = "allow-scripts";
  box.append(frame);
}
addEventListener("message", (event) => {
  for (const frame of document.querySelectorAll(".deck-thumb iframe")) {
    if (event.source !== frame.contentWindow || event.data?.type !== "where" || frame.ready) continue;
    frame.ready = true;
    showStop(frame.parentNode, frame.parentNode.stop);
  }
});

function renderDeckNav(item) {
  const peeks = [$("#presentation-previous .deck-thumb"), $("#presentation-next .deck-thumb")];
  const stops = item?.stops ?? [];
  const key = item && JSON.stringify([item.id, deckSrc(item), stops]);
  if (deckNav?.key !== key) {
    deckNav?.observer.disconnect();
    peeks.forEach((box) => box.replaceChildren());
    $("#presentation-slides").replaceChildren();
    deckNav = null;
    if (!item) return;
    const src = deckSrc(item);
    peeks.forEach((box) => loadThumb(box, src));
    // In view, a slide's copy loads; out of view, it's dropped
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) isIntersecting ? (loadThumb(target, src), showStop(target, target.stop)) : target.replaceChildren();
    }, { root: $("#presentation-slides"), rootMargin: "80px" });
    // One per slide, showing it finished (its last stop); a click goes to its first
    const slides = [...new Set(stops.map(([slide]) => slide))].map((slide) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "deck-slide";
      button.setAttribute("role", "listitem");
      button.innerHTML = `<span class="deck-thumb" aria-hidden="true"></span><span></span>`;
      button.lastChild.textContent = `Slide ${slide + 1}`;
      const first = stops.findIndex((stop) => stop[0] === slide);
      button.firstChild.stop = stops.findLast((stop) => stop[0] === slide);
      button.addEventListener("click", () => window.dryfly.step(item.id, first - deckNav.at));
      observer.observe(button.firstChild);
      return { button, slide };
    });
    $("#presentation-slides").replaceChildren(...slides.map((entry) => entry.button));
    deckNav = { key, observer, slides, at: null };
  }
  const at = Math.max(0, Math.min(item.at ?? 0, stops.length - 1));
  showStop(peeks[0], stops[at - 1] ?? null);
  showStop(peeks[1], stops[at + 1] ?? null);
  $("#presentation-previous").disabled = at <= 0;
  $("#presentation-next").disabled = at >= stops.length - 1;
  if (deckNav.at === at) return;
  deckNav.at = at;
  const grid = $("#presentation-slides");
  for (const { button, slide } of deckNav.slides) {
    button.setAttribute("aria-current", String(slide === stops[at]?.[0]));
    // the current slide kept in view, scrolling the grid only, not the editor around it
    const top = button.offsetTop;
    if (slide === stops[at]?.[0] && (top < grid.scrollTop || top + button.offsetHeight > grid.scrollTop + grid.clientHeight)) grid.scrollTop = top - 4;
  }
}

/**
 * Loads a presentation out of sight, sandboxed as on the program, to learn every stop its Next lands on (see
 * dmx-deck/src/dryfly.ts), and keeps them with the graphic. Done when it's added or relinked and when Dryfly opens,
 * so a deck built again with more slides is counted again.
 */
function readStops(deckKey) {
  const frame = Object.assign(document.createElement("iframe"), { hidden: true, src: `${programOrigin}/deck/${deckKey}/index.html?output` });
  frame.sandbox = "allow-scripts";
  const done = () => (removeEventListener("message", heard), frame.remove());
  const heard = (event) => {
    const item = show.cart.find((entry) => entry.deckKey === deckKey);
    if (event.source !== frame.contentWindow || event.data?.type !== "where" || !Array.isArray(event.data.stops)) return;
    done();
    const stops = event.data.stops.filter((stop) => Array.isArray(stop) && stop.length === 2 && stop.every(Number.isInteger));
    if (item && JSON.stringify(item.stops) !== JSON.stringify(stops)) (item.stops = stops), save();
  };
  addEventListener("message", heard);
  setTimeout(done, 15000); // a folder that isn't a deck Dryfly can step never answers
  document.body.append(frame);
}

/** Reads every presentation's stops and fonts again, for a show just opened. */
const readDecks = () => {
  for (const item of show.cart) if (item.presentation) readStops(item.deckKey), checkFonts(item.id, false);
};

/**
 * Notes the fonts a presentation links from the internet that aren't downloaded yet ("fontsMissing", their names).
 * With "ask", offers to download them: the only time Dryfly goes online for a deck, and only when the operator says so.
 */
async function checkFonts(id, ask) {
  const missing = (await window.dryfly.deckFonts(id)).filter((font) => !font.downloaded);
  const names = missing.flatMap((font) => (font.families.length ? font.families : [`a font from ${font.host}`]));
  const item = show.cart.find((entry) => entry.id === id);
  if (item && JSON.stringify(item.fontsMissing ?? []) !== JSON.stringify(names)) (names.length ? (item.fontsMissing = names) : delete item.fontsMissing), await save();
  if (!ask || !names.length) return;
  const hosts = [...new Set(missing.map((font) => font.host))].join(" and ");
  if (confirm(`This deck uses fonts from the internet (${hosts}): ${names.join(", ")}.\n\nOn air a deck can't reach the internet, so they'd show as a fallback font. Download them once to this Mac?`)) await downloadFonts(id);
}
async function downloadFonts(id) {
  $("#presentation-download").disabled = true;
  const result = await window.dryfly.downloadDeckFonts(id);
  $("#presentation-download").disabled = false;
  if (result.error) alert(result.error);
  await checkFonts(id, false);
}

/** A time in a video as m:ss.ss. */
const clock = (seconds) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, "0")}`;

function renderVideoEditor(item) {
  const options = (select, list, nameOf, none) => {
    const key = JSON.stringify(list.map((entry) => [entry.id, nameOf(entry)]));
    if (select.dataset.key !== key) select.dataset.key = key, select.replaceChildren(...(none ? [new Option(none, "")] : []), ...list.map((entry) => new Option(nameOf(entry) || "Unnamed", entry.id)));
  };
  options($("#video-in"), show.animations, (a) => a.name);
  options($("#video-out"), show.animations, (a) => a.name);
  options($("#video-head"), show.stingers, DryFlyStinger.name, "None");
  options($("#video-tail"), show.stingers, DryFlyStinger.name, "None");
  $("#video-in").value = item.wayIn ?? "fade";
  $("#video-out").value = item.wayOut ?? "fade";
  $("#video-head").value = item.headStinger ?? "";
  $("#video-tail").value = item.tailStinger ?? "";
  $("#video-in").disabled = Boolean(item.headStinger);
  $("#video-out").disabled = Boolean(item.tailStinger);
  if (document.activeElement !== $("#video-volume")) $("#video-volume").value = item.volume ?? "";
  for (const k of ["holdStart", "holdEnd"]) if (document.activeElement !== $(`#video-${k}`)) $(`#video-${k}`).value = item[k] > 0 ? item[k] : "";
  $("#video-holdUntilCleared").checked = Boolean(item.holdUntilCleared);
  for (const k of ["fadeIn", "fadeOut", "lockSync"]) $(`#video-${k}`).checked = Boolean(item[k]);
  showSync(item.id);
  $("#video-trim").textContent = item.inPoint || item.outPoint
    ? `From ${clock(item.inPoint || 0)} to ${clock(item.outPoint ?? item.duration ?? 0)}, ${DryFlyShow.playLength(item).toFixed(1)} s`
    : "The whole video";
  // Load to: a preview to find the moment in, and where the next Take starts
  const preview = $("#video-preview");
  if (preview.dataset.src !== imageUrl(item)) (preview.dataset.src = preview.src = imageUrl(item)), (preview.onloadeddata = () => (preview.currentTime = item.loadAt ?? item.inPoint ?? 0));
  if (document.activeElement !== $("#video-loadAt")) $("#video-loadAt").value = item.loadAt != null ? clock(item.loadAt) : "";
  $("#video-load-take").textContent = item.live ? "Start again from here" : "Take from here";
  $("#video-load-hint").textContent = item.loadAt != null
    ? `The next Take starts at ${clock(item.loadAt)}, then plays from the top again after. Clear the box to start from the top.`
    : "Takes play from the top. Scrub the preview, or type minutes:seconds, to start the next Take part way in.";
  $("#video-holdEnd").disabled = Boolean(item.holdUntilCleared);
  $("#video-hint").textContent = item.holdUntilCleared
    ? `Plays ${DryFlyShow.playLength(item).toFixed(1)} s, then stays on its last frame until you clear it; a tail stinger plays then. Its sound plays out of this Mac. A stinger here covers it coming and going without cutting the switcher.`
    : `Plays ${DryFlyShow.playLength(item).toFixed(1)} s, on screen ${DryFlyShow.videoLength(item).toFixed(1)} s with its holds, then clears itself; a tail stinger cuts on its last frame. Its sound plays out of this Mac. A stinger here covers it coming and going without cutting the switcher.`;
}

const FADE = 500; // ms a video's sound fades up or down over

// The sync readout: how far each playing video's picture (from the program pages) and sound are from the clock
const pictureSync = new Map(); // video id → Map(program page → { startAt, picture ms, at })
window.dryfly.onSync(({ page, id, startAt, picture }) => {
  if (!pictureSync.has(id)) pictureSync.set(id, new Map());
  pictureSync.get(id).set(page, { startAt, picture, at: Date.now() });
  showSync(id);
});
const ms = (value) => `${Math.abs(Math.round(value))} ms ${value >= 0 ? "ahead" : "behind"}`;
function showSync(id) {
  if (id !== selected) return;
  const item = show.cart.find((entry) => entry.id === id);
  const sound = videoSound.get(id);
  // the program page furthest out, of those reporting on this run of the video
  const pages = [...(pictureSync.get(id)?.values() ?? [])].filter((r) => r.startAt === item?.run?.startAt && Date.now() - r.at < 2000);
  const picture = pages.length ? pages.reduce((a, b) => (Math.abs(b.picture) > Math.abs(a.picture) ? b : a)).picture : null;
  const playing = item?.run && Date.now() < item.run.endAt && (picture !== null || sound?.error !== undefined);
  $("#video-sync").hidden = !playing;
  if (!playing) return;
  const parts = [picture !== null ? `picture ${ms(picture)}` : "no picture reported", sound?.error !== undefined ? `sound ${ms(sound.error)}` : "sound not started"];
  $("#video-sync").textContent = `Against the clock: ${parts.join(", ")}${item.lockSync ? " (Locked sync keeps both on it)" : ""}. The sound waits ${soundOffset()} ms (Sound offset) for the picture to reach air.`;
}

/** A video's sound plays at its volume times its fade (0 silent to 1 full). */
const setLevel = (entry) => (entry.gain ? (entry.gain.gain.value = entry.level * entry.fade) : (entry.audio.volume = entry.level * entry.fade));
/** Fades a video's sound to "to" (0 to 1) over FADE ms, then runs done. */
function fadeSound(entry, to, done = () => {}) {
  clearInterval(entry.fading);
  const [from, start] = [entry.fade, Date.now()];
  entry.fading = setInterval(() => {
    const k = Math.min(1, (Date.now() - start) / FADE);
    entry.fade = from + (to - from) * k;
    setLevel(entry);
    if (k === 1) clearInterval(entry.fading), done();
  }, 20);
}

// Locked sync's sound: the video's own sound track, decoded ahead (kept in memory while a video with Locked sync is in the cart)
// shortcut: decodes the whole track, about 23 MB a stereo minute, so an hour-long video takes over a gigabyte; stream it if videos get that long
const videoBuffers = new Map(); // video file → its decoded sound, or null if it has none
function videoBuffer(item) {
  const key = item.path ?? item.video;
  if (!videoBuffers.has(key)) {
    const loading = window.dryfly.videoSound(item.id).then((data) => (data ? audioOut.decodeAudioData(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)) : null));
    videoBuffers.set(key, loading.catch(() => null)); // a video with no sound stays silent, not asked again
  }
  return videoBuffers.get(key);
}

/** Starts a Locked sync video's sound on the audio clock, and keeps that clock on the show's clock as it plays. */
function lockedSound(entry, item, from) {
  videoBuffer(item).then((buffer) => {
    if (!buffer || videoSound.get(item.id) !== entry) return; // no sound, or gone while it loaded
    const inPoint = item.inPoint || 0;
    const length = DryFlyShow.playLength(item);
    const when = audioTime(from);
    const into = Math.max(0, audioOut.currentTime - when); // loaded late: in step from where it should be
    if (into >= length) return;
    const source = new AudioBufferSourceNode(audioOut, { buffer });
    source.connect(entry.gain);
    source.start(Math.max(audioOut.currentTime, when), inPoint + into, length - into);
    Object.assign(entry, { source, at: Math.max(audioOut.currentTime, when), pos: inPoint + into, rate: 1 });
    // The audio clock and the show's clock tick at very slightly different speeds; twice a second, see how far the
    // sound has drifted and nudge its speed (by at most 0.1%, unheard) to take it back
    entry.drift = setInterval(() => {
      const stamp = audioOut.getOutputTimestamp();
      if (!stamp.performanceTime || stamp.contextTime <= entry.at) return;
      entry.pos += (stamp.contextTime - entry.at) * entry.rate;
      entry.at = stamp.contextTime;
      if (entry.pos >= inPoint + length) return clearInterval(entry.drift);
      const error = entry.pos - inPoint - (performance.timeOrigin + stamp.performanceTime - from) / 1000; // seconds, + ahead
      entry.error = error * 1000;
      entry.rate = 1 - Math.max(-0.001, Math.min(0.001, error / 2));
      source.playbackRate.value = entry.rate;
      showSync(item.id);
    }, 500);
  });
}

/**
 * Plays each video's sound out of this Mac, from when it starts on the program to when it goes, fading up over its
 * first half second and down over its last if the video asks, Sound offset later so it reaches air with its picture.
 * Locked sync plays it with Web Audio, on the audio clock; otherwise an audio element just starts on the clock.
 */
function soundVideos() {
  const stop = (id, entry) => {
    entry.timers.forEach(clearTimeout), clearInterval(entry.fading), clearInterval(entry.drift);
    entry.audio?.pause();
    try {
      entry.source?.stop();
    } catch {} // not started yet
    if (videoSound.get(id) === entry) videoSound.delete(id);
  };
  const level = (item) => (item.volume ?? 100) / 100;
  const later = (entry, ms, run) => entry.timers.push(setTimeout(run, ms - Date.now()));
  for (const item of show.cart) {
    if (item.video && item.lockSync && !item.missing) videoBuffer(item); // decoded ahead of Take
    const run = item.video ? item.run : null;
    let entry = videoSound.get(item.id);
    if (entry && entry.startAt !== run?.startAt) stop(item.id, entry), (entry = null);
    if (!run || (!entry && run.outAt !== null && run.outAt + soundOffset() <= Date.now())) continue;
    if (!entry) {
      // from its in point, after its first frame's hold, to its out point, as on the program
      const from = DryFlyShow.playFrom(item) + soundOffset();
      const to = from + DryFlyShow.playLength(item) * 1000;
      entry = { startAt: run.startAt, from, outAt: null, timers: [], fade: item.fadeIn ? 0 : 1 };
      videoSound.set(item.id, entry);
      const mine = entry;
      if (item.lockSync) {
        entry.gain = new GainNode(audioOut, { gain: 0 });
        entry.gain.connect(audioOut.destination);
        lockedSound(entry, item, from);
        later(entry, from, () => item.fadeIn && fadeSound(mine, 1));
      } else {
        const audio = (entry.audio = new Audio(imageUrl(item)));
        later(entry, from, () => {
          audio.currentTime = (item.inPoint || 0) + Math.max(0, (Date.now() - from) / 1000);
          audio.play().catch(() => {});
          if (item.fadeIn) fadeSound(mine, 1);
          // How far it is from the clock, for the readout; an audio element only says roughly
          mine.drift = setInterval(() => {
            if (audio.paused) return;
            mine.error = (audio.currentTime - (item.inPoint || 0) - (Date.now() - from) / 1000) * 1000;
            showSync(item.id);
          }, 500);
        });
        later(entry, to, () => audio.pause());
      }
      if (item.fadeOut) later(entry, to - FADE, () => fadeSound(mine, 0));
    }
    entry.level = level(item);
    setLevel(entry);
    if (run.outAt !== null && entry.outAt !== run.outAt) {
      entry.outAt = run.outAt;
      const mine = entry;
      const playing = () => (mine.audio ? !mine.audio.paused : Boolean(mine.source));
      // Taken off early: it fades down from there, if it fades at all
      later(entry, run.outAt + soundOffset(), () => (item.fadeOut && playing() ? fadeSound(mine, 0, () => stop(item.id, mine)) : stop(item.id, mine)));
    }
  }
  // Decoded sound is let go once no video with Locked sync uses it
  const wanted = new Set(show.cart.filter((item) => item.video && item.lockSync).map((item) => item.path ?? item.video));
  for (const key of videoBuffers.keys()) if (!wanted.has(key)) videoBuffers.delete(key);
  const ids = new Set(show.cart.map((item) => item.id));
  for (const [id, entry] of videoSound) if (!ids.has(id)) stop(id, entry);
}

function buildThemes() {
  const groups = () =>
    Object.entries(LTE.CATS).map(([category, ids]) => {
      const group = document.createElement("optgroup");
      group.label = CATEGORY_NAMES[category] ?? label(category);
      for (const id of ids) group.append(new Option(LTE.THEMES[id].name, id));
      return group;
    });
  $("#theme").replaceChildren(new Option("Show theme", ""), ...groups());
  $("#show-theme").replaceChildren(...groups());
  themeTiles($("#show-themes"), (theme) => ({ type: "lower", fields: LTE.defaults("lower"), theme, palette: 0 }), (theme) => setShowTheme(theme, 0));
  // The graphic open in the editor, in each theme
  themeTiles($("#themes"), (theme) => ({ type: selectedItem()?.type ?? "lower", fields: selectedItem()?.fields ?? {}, theme, palette: 0 }), (theme) => edit((item) => ((item.theme = theme), (item.palette = 0))));
}

// The show's own themes (src/themes.js): copies of a theme, edited in the Show theme panel when the show uses one
const ownTheme = () => show.themes?.find((theme) => theme.id === show.theme.theme);
const hexOf = (colour) => LTE.hex(LTE.parseCol(LTE.solid(colour)));
const alphaOf = (colour) => LTE.parseCol(LTE.solid(colour))[3];
const tint = (hex, alpha) => (alpha >= 1 ? hex : `rgba(${LTE.parseCol(hex).slice(0, 3).join(",")},${alpha})`);
// Big previews, read each frame so every edit shows at once: a lower third in the show theme, and the graphic open in the editor
const sampleLower = () => ({ type: "lower", fields: LTE.defaults("lower"), ...show.theme });
preview($("#show-preview"), sampleLower);
preview($("#theme-preview"), () => {
  const item = selectedItem();
  return item && themed(item) ? { type: item.type, fields: item.fields, ...themeOf(item), theme: DryFlyShow.tunedTheme(LTE, themeOf(item).theme, themeOf(item).palette, item) } : sampleLower();
});
let themesKey = null;
/** Puts the show's own themes in the engine, and rebuilds the theme lists when one is added, removed or renamed. */
function syncThemes() {
  DryFlyThemes.register(LTE, show.themes);
  const key = JSON.stringify((show.themes ?? []).map((theme) => [theme.id, theme.name]));
  if (key !== themesKey) (themesKey = key), buildThemes();
}
function renderOwnTheme(theme) {
  $("#theme-edit").hidden = !theme;
  $("#theme-new").textContent = theme ? "Copy this theme" : "New theme from this";
  if (!theme) return;
  const set = (input, value, prop = "value") => document.activeElement !== input && (input[prop] = value);
  set($("#own-name"), theme.name);
  set($("#own-display"), theme.f.d.replace(/"/g, ""));
  set($("#own-body"), theme.f.b.replace(/"/g, ""));
  set($("#own-upper"), Boolean(theme.f.up), "checked");
  for (const input of document.querySelectorAll("#theme-edit [data-colour]")) {
    const colour = theme.c[input.dataset.colour];
    set(input, colour && colour !== "none" ? hexOf(colour) : "#000000");
  }
  set($("#own-opacity"), Math.round(alphaOf(theme.c.main) * 100));
  set($("#own-shape"), theme.shape);
  set($("#own-anim"), theme.anim);
  set($("#own-lead"), theme.lead ?? "");
  set($("#own-gap"), theme.gap ?? 0);
  for (const input of document.querySelectorAll("#theme-edit [data-flag]")) set(input, Boolean(theme[input.dataset.flag]), "checked");
}
// Each change draws in the previews at once and saves, like the graphics' own fields
document.querySelectorAll("#theme-edit [data-colour]").forEach(withHex);
$("#theme-edit").addEventListener("input", ({ target }) => {
  const theme = ownTheme();
  if (!theme) return;
  const { colour, flag } = target.dataset;
  // shortcut: a gradient panel becomes one colour once its colour is picked; offer two stops if gradients are wanted
  if (colour) theme.c[colour] = colour === "main" || colour === "alt" ? tint(target.value, alphaOf(theme.c.main)) : target.value;
  else if (flag) theme[flag] = target.checked;
  else if (target.id === "own-name") theme.name = target.value.trim() || "Your theme";
  else if (target.id === "own-display") theme.f.d = `"${target.value}"`;
  else if (target.id === "own-body") theme.f.b = `"${target.value}"`;
  else if (target.id === "own-upper") theme.f.up = target.checked;
  else if (target.id === "own-shape") theme.shape = target.value;
  else if (target.id === "own-anim") theme.anim = target.value;
  else if (target.id === "own-lead") target.value ? (theme.lead = target.value) : delete theme.lead;
  else if (target.id === "own-gap") theme.gap = Math.max(0, Number(target.value) || 0);
  else if (target.id === "own-opacity") {
    const alpha = Number(target.value) / 100;
    if (!(alpha >= 0.2 && alpha <= 1)) return; // mid-typing, or out of range
    for (const k of ["main", "alt"]) if (theme.c[k] && theme.c[k] !== "none") theme.c[k] = tint(hexOf(theme.c[k]), alpha);
  }
  syncThemes();
  drawThumbs();
  save();
});
$("#theme-new").addEventListener("click", () => {
  const theme = DryFlyThemes.copy(LTE, show.theme.theme, show.theme.palette, newId());
  show.themes = [...(show.themes ?? []), theme];
  syncThemes();
  setShowTheme(theme.id, 0);
});
$("#own-remove").addEventListener("click", () => {
  const theme = ownTheme();
  if (!theme || !confirm(`Remove the theme ${theme.name}? The show and any graphics using it go back to ${LTE.THEMES[theme.from].name}.`)) return;
  DryFlyThemes.remove(show, theme.id);
  syncThemes();
  save();
});

// Graphics that set their own theme don't follow the show theme; after it changes, offer to bring them all in line
let askApply = false;
const ownThemes = () => show.cart.filter((item) => !item.look && !item.image && !item.video && item.theme);
function setShowTheme(theme, palette) {
  show.theme = { theme, palette };
  askApply = true;
  save();
}

$("#zones-open").addEventListener("click", () => ((zonesOpen = !zonesOpen), (outputOpen = projectOpen = false), render()));
$("#add-zone").addEventListener("click", () => {
  show.zones.push({ id: newId(), name: `Zone ${show.zones.length + 1}`, x: 64, y: 64, width: 960, hidden: false, animation: show.animations[0]?.id ?? null });
  save();
});
$("#add-animation").addEventListener("click", () => {
  show.animations.push({ id: newId(), name: `Animation ${show.animations.length + 1}`, style: "slide", duration: 0.7, easing: EASINGS[0][0] });
  save();
});
// Projects: shows saved by name to open later. The open project saves as it changes, so there's no Save button.
async function showProjects(list) {
  const { projects, current, error } = list ?? (await window.dryfly.projects());
  $("#project-status").textContent = error ?? "";
  $("#project-status").hidden = !error;
  if (!projects) return;
  $("#project-list").replaceChildren(
    ...projects.map((name) => {
      const row = Object.assign(document.createElement("div"), { className: "project-row" });
      const open = Object.assign(document.createElement("button"), { type: "button", className: "quiet", textContent: name === current ? "Open now" : "Open", disabled: name === current });
      open.addEventListener("click", async () => {
        if (!show.project && !confirm("This show isn't saved as a project, so opening another replaces it. Open anyway?")) return;
        const opened = await window.dryfly.openProject(name);
                showProjects(opened);
        readDecks(); // the project's decks may have been rebuilt, or saved before their steps were read
      });
      const remove = Object.assign(document.createElement("button"), { type: "button", className: "quiet danger", textContent: "Delete" });
      remove.addEventListener("click", async () => confirm(`Delete the project ${name}? This can't be undone.`) && showProjects(await window.dryfly.deleteProject(name)));
      row.append(Object.assign(document.createElement("span"), { textContent: name }), open, remove);
      return row;
    }),
  );
  $("#project-empty").hidden = projects.length > 0;
}
$("#project-open").addEventListener("click", () => {
  projectOpen = !projectOpen;
  outputOpen = zonesOpen = false;
  render();
  if (projectOpen) showProjects();
});
$("#project-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const result = await window.dryfly.saveProject($("#project-new").value);
  if (!result.error) $("#project-new").value = "";
  showProjects(result);
});
$("#slides-url").addEventListener("change", (event) => ((show.slides.url = event.target.value.trim()), save()));
$("#add").addEventListener("click", () => openMenu($("#add-menu").hidden));
$("#clear-all").addEventListener("click", () => (stopSounds(), window.dryfly.stop()));
$("#add-cue").addEventListener("click", addCue);
$("#go").addEventListener("click", () => window.dryfly.go());
$("#to-top").addEventListener("click", () => window.dryfly.standby(0));
for (const tab of document.querySelectorAll("[data-view]")) tab.addEventListener("click", () => ((view = tab.dataset.view), render()));
$("#hold").addEventListener("input", (event) => edit((item) => (item.hold = Math.max(0, Number(event.target.value) || 0))));
$("#media-relink").addEventListener("click", () => relink("graphic"));
$("#presentation-download").addEventListener("click", () => downloadFonts(selected));
$("#presentation-next").addEventListener("click", () => window.dryfly.step(selected, 1));
$("#presentation-previous").addEventListener("click", () => window.dryfly.step(selected, -1));
$("#sound-relink").addEventListener("click", () => relink("sound"));
$("#video-volume").addEventListener("input", (event) => {
  const volume = event.target.value === "" ? undefined : Math.max(0, Math.min(100, Number(event.target.value) || 0));
  edit((item) => (item.volume = volume));
  if (videoSound.has(selected)) (videoSound.get(selected).level = (volume ?? 100) / 100), setLevel(videoSound.get(selected)); // heard straight away
});
$("#video-trim-open").addEventListener("click", () => window.dryfly.trim(selected));
// Load to, typed as m:ss or seconds, kept inside the video's in and out points
const loadTo = (seconds) => edit((item) => (item.loadAt = seconds == null ? undefined : Math.max(item.inPoint || 0, Math.min(seconds, item.outPoint ?? item.duration ?? seconds))));
$("#video-loadAt").addEventListener("change", (event) => {
  const text = event.target.value.trim();
  const seconds = text.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
  if (!text) loadTo(null);
  else if (Number.isFinite(seconds)) loadTo(seconds), ($("#video-preview").currentTime = selectedItem()?.loadAt ?? seconds);
  else event.target.value = "";
});
$("#video-load-here").addEventListener("click", () => loadTo($("#video-preview").currentTime));
$("#video-load-take").addEventListener("click", () => window.dryfly.take(selected).then((result) => result?.error && alert(result.error)));
for (const k of ["fadeIn", "fadeOut", "lockSync"]) $(`#video-${k}`).addEventListener("change", (event) => edit((item) => (item[k] = event.target.checked || undefined)));
$("#video-holdUntilCleared").addEventListener("change", (event) => edit((item) => (item.holdUntilCleared = event.target.checked || undefined)));
for (const k of ["holdStart", "holdEnd"]) {
  $(`#video-${k}`).addEventListener("input", (event) => edit((item) => (item[k] = Math.max(0, Number(event.target.value) || 0) || undefined)));
}
for (const [id, key] of [["#video-in", "wayIn"], ["#video-out", "wayOut"], ["#video-head", "headStinger"], ["#video-tail", "tailStinger"]]) {
  $(id).addEventListener("change", (event) => edit((item) => (item[key] = event.target.value || null)));
}
// A theme graphic's own changes to its theme; blank, or the theme's value, follows the theme
const tuningValue = {
  headingSize: (n) => (n >= 10 && n !== 100 ? n : undefined),
  textSize: (n) => (n >= 10 && n !== 100 ? n : undefined),
  padding: (n) => (n >= 0 && n !== 100 ? n : undefined),
  tracking: (n) => (n !== 0 && n >= -10 && n <= 40 ? n : undefined),
  opacity: (n) => (n >= 0 && n <= 100 ? n : undefined),
};
for (const key of DryFlyShow.TUNING) $(`#${key}`).addEventListener("input", (event) => edit((item) => (item[key] = event.target.value === "" ? undefined : tuningValue[key](Number(event.target.value)))));
for (const key of ["x", "y"]) $(`#${key}`).addEventListener("input", (event) => edit((item) => (item[key] = Number(event.target.value) || undefined)));
$("#size").addEventListener("input", (event) => edit((item) => (item.size = Number(event.target.value) >= 10 && Number(event.target.value) !== 100 ? Number(event.target.value) : undefined)));
$("#cue-name").addEventListener("input", (event) => editCue((cue) => (cue.name = event.target.value)));
$("#cue-wait").addEventListener("input", (event) => editCue((cue) => (cue.wait = Math.max(0, Number(event.target.value) || 0))));
$("#cue-stinger").addEventListener("change", (event) => editCue((cue) => (cue.stinger = event.target.value || null)));
$("#add-stinger").addEventListener("click", addStinger);
// The camera picture: behind the monitor and the theme previews, for mocking up how graphics sit on a shot. It's
// this window's only, kept on this Mac, and never reaches the program, OBS or the UltraStudio.
const CAMERAS = [["campus", "Campus"], ["classroom", "Classroom"], ["interview", "Interview"], ["keynote", "Keynote"], ["lecture-stage", "Lecture stage"], ["lecture-wide", "Lecture, from the audience"], ["news-desk", "News desk"], ["podcast", "Podcast"], ["sanctuary", "Sanctuary"], ["stadium", "Stadium"]];
function showCamera() {
  const own = JSON.parse(localStorage.getItem("camera-own") ?? "null"); // { name, url }
  const chosen = localStorage.getItem("camera") ?? "";
  $("#camera").replaceChildren(new Option("None", ""), ...CAMERAS.map(([file, name]) => new Option(name, file)), ...(own ? [new Option(own.name, "own")] : []), new Option("Your own image…", "pick"));
  $("#camera").value = chosen === "own" && !own ? "" : chosen;
  const url = chosen === "own" ? own?.url : chosen && `../backdrops/${chosen}.svg`;
  document.documentElement.style.setProperty("--camera", url ? `url("${url}")` : "linear-gradient(transparent, transparent)");
}
$("#camera").addEventListener("change", async (event) => {
  if (event.target.value === "pick") {
    const { images: [found] = [], error } = await window.dryfly.addImages(true);
    if (error) alert(error);
    // A picked picture links to its file; a PDF's first page is the PNG Dryfly made of it
    if (found) localStorage.setItem("camera-own", JSON.stringify({ name: found.name, url: found.path ? fileUrl(found.path) : `${programOrigin}/images/${encodeURIComponent(found.image)}` }));
    if (found) localStorage.setItem("camera", "own");
  } else localStorage.setItem("camera", event.target.value);
  showCamera();
});
showCamera();
// A video stinger links to the video where it is; its cut starts in the middle, where most stingers cover the screen
$("#add-video-stinger").addEventListener("click", async () => {
  const [found] = await window.dryfly.addVideos(true);
  const read = found && (await readVideo(found));
  if (!read) return;
  const stinger = { id: newId(), videoFile: found.path, name: found.name, duration: read.duration, cut: read.duration / 2, sound: null };
  show.stingers.push(stinger);
  selectedStinger = stinger.id;
  switcherOpen = false;
  save();
});
$("#stinger-video-relink").addEventListener("click", async () => {
  const [found] = await window.dryfly.addVideos(true);
  const read = found && (await readVideo(found));
  if (read) editStinger((stinger) => (Object.assign(stinger, { videoFile: found.path, duration: read.duration, cut: Math.min(stinger.cut, read.duration) }), delete stinger.missing));
});
$("#stinger-name").addEventListener("input", (event) => editStinger((stinger) => (stinger.name = event.target.value)));
const setCut = (seconds) => Number.isFinite(seconds) && editStinger((stinger) => (stinger.cut = Math.max(0, Math.min(seconds, stinger.duration))));
$("#stinger-cut").addEventListener("input", (event) => event.target.value !== "" && setCut(Number(event.target.value)));
$("#stinger-cut").addEventListener("change", () => ($("#stinger-preview").currentTime = selectedStingerEntry()?.cut ?? 0));
$("#stinger-cut-here").addEventListener("click", () => setCut($("#stinger-preview").currentTime));
$("#add-sound").addEventListener("click", async () => {
  const added = (await window.dryfly.addSounds()).map((sound) => ({ id: newId(), ...sound }));
  if (!added.length) return;
  show.sounds.push(...added);
  selectedSound = added.at(-1).id;
  save();
});
$("#sound-name").addEventListener("input", (event) => editSound((sound) => (sound.name = event.target.value)));
$("#sound-volume").addEventListener("input", (event) => {
  const volume = event.target.value === "" ? undefined : Math.max(0, Math.min(100, Number(event.target.value) || 0));
  editSound((sound) => (sound.volume = volume));
  if (sounding.has(selectedSound)) sounding.get(selectedSound).volume = (volume ?? 100) / 100; // heard straight away
});
$("#sound-remove").addEventListener("click", () => {
  sounding.has(selectedSound) && stopSound(selectedSound);
  DryFlyShow.removeEntry(show, "sounds", selectedSound);
  selectedSound = null;
  save();
});
$("#switcher-open").addEventListener("click", () => ((selectedStinger = null), (switcherOpen = true), (outputOpen = zonesOpen = projectOpen = false), render()));
$("#switcher-address").addEventListener("change", (event) => ((show.switcher.address = event.target.value.trim()), save()));
$("#switcher-key").addEventListener("change", (event) => ((show.switcher.key = event.target.value), save()));
$("#key-off").addEventListener("click", () => $("#switcher-title").click());
$("#switcher-offset").addEventListener("input", (event) => ((show.switcher.offset = Number(event.target.value) || 0), save()));
$("#stinger-look").addEventListener("change", (event) =>
  editStinger((stinger) => {
    const sample = Stinger50.THEMES[Number(event.target.value)].sample;
    Object.assign(stinger, { look: Number(event.target.value), variation: 0, colours: 0 });
    // new look, its own sample text, unless the operator wrote their own
    for (const k of ["head", "sub", "tag"]) if (!stinger[k] || Stinger50.THEMES.some((t) => t.sample[k] === stinger[k])) stinger[k] = sample[k];
    // and its own sound, unless the operator picked None or a file of their own
    if (stinger.sound && !stinger.soundFile) stinger.sound = Stinger50.THEMES[stinger.look].id;
  }),
);
// The operator's own sound links to the file where it is, as the Sounds tab's do
const pickStingerSound = async () => {
  const [found] = await window.dryfly.addSounds(true);
  if (found) editStinger((stinger) => (Object.assign(stinger, { sound: null, soundFile: found.file }), delete stinger.missing));
  else render(); // cancelled: the menu goes back to what it was
};
$("#stinger-sound").addEventListener("change", (event) => {
  if (event.target.value === "file") return pickStingerSound();
  editStinger((stinger) => (delete stinger.soundFile, delete stinger.missing, (stinger.sound = event.target.value || null)));
});
$("#stinger-sound-pick").addEventListener("click", pickStingerSound);
$("#stinger-volume").addEventListener("input", (event) => {
  const volume = event.target.value === "" ? undefined : Math.max(0, Math.min(100, Number(event.target.value) || 0));
  editStinger((stinger) => (stinger.soundVolume = volume));
});
$("#stinger-variation").addEventListener("change", (event) => editStinger((stinger) => (stinger.variation = Number(event.target.value))));
for (const k of ["head", "sub", "tag"]) $(`#stinger-${k}`).addEventListener("input", (event) => editStinger((stinger) => (stinger[k] = event.target.value)));
$("#stinger-remove").addEventListener("click", () => {
  DryFlyShow.removeEntry(show, "stingers", selectedStinger);
  selectedStinger = null;
  save();
});
$("#cue-slides").addEventListener("change", (event) => editCue((cue) => (cue.slides = event.target.value || null)));
$("#cue-animation").addEventListener("change", (event) => editCue((cue) => (cue.animation = event.target.value || null)));
$("#cue-standby").addEventListener("click", () => window.dryfly.standby(show.cues.findIndex((cue) => cue.id === selectedCue)));
$("#cue-remove").addEventListener("click", () => {
  DryFlyShow.removeEntry(show, "cues", selectedCue);
  selectedCue = null;
  save();
});
$("#theme").addEventListener("change", (event) => edit((item) => ((item.theme = event.target.value || null), (item.palette = 0))));
$("#show-theme").addEventListener("change", (event) => setShowTheme(event.target.value, 0));
$("#show-apply-yes").addEventListener("click", () => {
  for (const item of ownThemes()) Object.assign(item, { theme: null, palette: 0 });
  askApply = false;
  save();
});
$("#show-apply-no").addEventListener("click", () => ((askApply = false), render()));
$("#show-theme-open").addEventListener("click", () => ((selected = null), (showThemeOpen = true), (askApply = false), (outputOpen = zonesOpen = projectOpen = false), render()));
$("#remote-open").addEventListener("click", () => window.dryfly.openCompanion());
$("#claude-open").addEventListener("click", () => window.dryfly.openClaude());
window.dryfly.onLooks((found) => ((looks = found), buildMenu(), render()));
window.dryfly.onRemote((next) => ((remote = next), show && render()));
$("#output-open").addEventListener("click", () => ((outputOpen = !outputOpen), (zonesOpen = projectOpen = false), render()));
$("#output-enabled").addEventListener("change", (event) => ((show.ultrastudio = event.target.checked), save()));
$("#sound-offset").addEventListener("input", (event) => ((show.soundOffset = Math.max(0, Math.min(1000, Number(event.target.value) || 0))), save()));
for (const button of document.querySelectorAll("[data-copy]")) {
  button.addEventListener("click", () => navigator.clipboard.writeText($(button.dataset.copy).textContent).then(() => {
    button.textContent = "Copied";
    setTimeout(() => (button.textContent = "Copy"), 1200);
  }));
}
$("#duplicate").addEventListener("click", () => {
  const item = selectedItem();
  if (item) addGraphic({ ...structuredClone(item), air: undefined });
});
$("#remove").addEventListener("click", () => (DryFlyShow.removeEntry(show, "cart", selected), (selected = null), save()));

const TAB_OF = { cart: "graphics", cues: "cues", stingers: "stingers", sounds: "sounds" }; // each list's tab
/** Undoes the last edit, or redoes it, and shows what changed, so nothing changes out of sight. */
async function undo(redo) {
  const result = await window.dryfly.undo(redo);
  if (result?.error) return alert(result.error);
  if (!result) return;
  const { list, id } = result;
  outputOpen = projectOpen = switcherOpen = false;
  zonesOpen = list === "zones" || list === "animations";
  if (TAB_OF[list]) view = TAB_OF[list];
  if (list === "cart" && id) selected = id;
  if (list === "cues" && id) selectedCue = id;
  if (list === "stingers" && id) selectedStinger = id;
  if (list === "sounds" && id) selectedSound = id;
  if (list === "theme" || list === "themes") (view = "graphics"), (selected = null), (showThemeOpen = true);
  // These keep what's typed in them, so they're made again with the values put back
  document.activeElement?.blur();
  for (const panel of ["#editor-fields", "#zones-form"]) delete $(panel).dataset.key;
  render();
  drawThumbs();
  if (list === "cart") readDecks(); // a relinked deck put back has its own steps
}
$("#undo").addEventListener("click", () => undo(false));
$("#redo").addEventListener("click", () => undo(true));
document.addEventListener("click", (event) => {
  if (!event.target.closest(".menu-wrap")) openMenu(false);
});

// Space is GO; 1–9 take or clear that graphic; F, L, R, C and O place the slides; Esc clears everything and stops
// waiting cues. Ignored while typing.
// The Next monitor: what the next GO puts up, shown while there's a cue on standby and room beside the program monitor
function placeNext() {
  const cue = show?.cues?.[show.standby];
  const loaded = show?.cart?.find((item) => item.id === show.loaded);
  const room = ($(".program").clientWidth - $("#preview").parentElement.offsetWidth) / 2 - 32;
  $("#next").hidden = (!cue && !loaded) || room < 120;
  $("#next").classList.toggle("is-loaded", Boolean(loaded));
  if ($("#next").hidden) return;
  $("#next").style.width = `${Math.min(room, 360)}px`;
  $("#next-name").textContent = loaded ? `Loaded · ${headline(loaded)}` : `Next · ${show.standby + 1}. ${cue.name || "Cue"}`;
}

// Keyboard shortcuts: listed from what the keys below do, with the show's own graphics and zones
function openKeys() {
  const rows = [[ "Space", "GO: take what's loaded, or fire the next cue" ], [ "Esc", "Clear all and stop sounds" ]];
  show.cart.slice(0, 9).forEach((item, index) => rows.push([String(index + 1), `Take or clear ${headline(item) || kindName(item)}`]));
  for (const zone of show.zones) if (ZONE_KEYS[zone.id]) rows.push([ZONE_KEYS[zone.id].toUpperCase(), `Slides to ${zone.name || zone.id}`]);
  rows.push(["⌘Z", "Undo the last edit (⇧⌘Z to redo)"], ["?", "This list"]);
  $("#keys-list").replaceChildren(...rows.flatMap(([key, what]) => [Object.assign(document.createElement("dt"), { textContent: key }), Object.assign(document.createElement("dd"), { textContent: what })]));
  if (!$("#keys").open) $("#keys").showModal();
}
$("#keys-open").addEventListener("click", openKeys);
$("#switcher-title").addEventListener("click", () => ((view = "stingers"), $("#switcher-open").click()));

document.addEventListener("keydown", (event) => {
  if ($("#keys").open) return; // the dialog takes Esc to close itself
  if (event.key === "Escape" && !$("#add-menu").hidden) return openMenu(false);
  // In a text field ⌘Z undoes the typing, as in any app
  if (event.metaKey && event.key.toLowerCase() === "z" && !event.target.closest("textarea, input:not([type=checkbox], [type=color], [type=range])")) return event.preventDefault(), undo(event.shiftKey);
  if (event.target.closest("input, textarea, select") || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === "Escape") return stopSounds(), window.dryfly.stop();
  if (event.key === " ") return event.preventDefault(), window.dryfly.go();
  if (event.key === "?") return openKeys();
  const number = Number(event.key);
  if (number >= 1 && number <= 9 && show.cart[number - 1]) toggleGraphic(show.cart[number - 1].id);
  const zone = show.zones.find((entry) => ZONE_KEYS[entry.id] === event.key.toLowerCase());
  if (zone) window.dryfly.place(zone.id);
});

// Every number field: press in it and drag up or down to change it, a step a pixel (Shift for ten). A click without
// a drag puts the cursor in it to type, as usual.
document.addEventListener("pointerdown", (down) => {
  const input = down.target.closest?.('input[type="number"]');
  if (!input || down.button !== 0 || input === document.activeElement) return; // already typing: click as usual
  down.preventDefault(); // no focus or text selection until we know it's a click, not a drag
  const step = Number(input.step) || 1;
  const decimals = (String(step).split(".")[1] ?? "").length;
  const start = Number(input.value || input.placeholder) || 0;
  let dragged = false;
  const move = (event) => {
    const steps = Math.round(down.clientY - event.clientY) * (event.shiftKey ? 10 : 1);
    if (!dragged && Math.abs(down.clientY - event.clientY) < 3) return;
    dragged = true;
    let value = start + steps * step;
    if (input.min !== "") value = Math.max(Number(input.min), value);
    if (input.max !== "") value = Math.min(Number(input.max), value);
    input.value = value.toFixed(decimals);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  // On the window, so the drag carries on once the pointer leaves the field
  addEventListener("pointermove", move);
  addEventListener("pointerup", (up) => {
    removeEventListener("pointermove", move);
    move(up); // the last move can arrive with the release
    if (dragged) input.dispatchEvent(new Event("change", { bubbles: true }));
    else input.focus(), input.select();
  }, { once: true });
});

// Drawing replaces the buttons, so one landing between a press and its release would lose the click: it waits for the release
let pressed = false;
let renderDue = false;
addEventListener("pointerdown", (event) => (pressed = Boolean(event.target.closest?.("button, .item"))), true);
for (const release of ["pointerup", "pointercancel", "blur"]) {
  addEventListener(release, () => setTimeout(() => {
    pressed = false;
    if (renderDue) (renderDue = false), render();
  })); // after the click itself
}

window.dryfly.onShow((next, history) => {
  show = next;
  steps = history;
  syncThemes();
  pressed ? (renderDue = true) : render();
  soundVideos();
  soundStinger();
});
Promise.all([window.dryfly.get(), window.dryfly.looks(), window.dryfly.remote(), window.dryfly.tables()]).then(([{ show: first, history, programUrl }, found, remoteNow, tablesNow]) => {
  tables = tablesNow;
  show = first;
  steps = history;
  looks = found;
  remote = remoteNow;
  // Every bundled font, for the show's own themes
  const families = [...new Set([...document.fonts].map((face) => face.family.replace(/["']/g, "")))].sort();
  for (const id of ["#own-display", "#own-body"]) $(id).replaceChildren(...families.map((family) => new Option(family, family)));
  syncThemes();
  $("#stinger-look").replaceChildren(...DryFlyStinger.LOOKS.map(({ look, index }) => new Option(look.name, index)));
  $("#stinger-sound").replaceChildren(new Option("None", ""), ...DryFlyStinger.LOOKS.map(({ look }) => new Option(look.name, look.id)), new Option("A file of your own…", "file"));
  buildMenu();
  programOrigin = new URL(programUrl).origin;
  $("#preview").src = programUrl;
  $("#next-preview").src = `${programUrl}?next`;
  new ResizeObserver(placeNext).observe($(".program"));
  $("#output-url").textContent = programUrl;
  readDecks();
  render();
  soundStinger(); // loads the stinger sounds ahead
  save(true); // stores each graphic's name, so Companion can use names straight away
});
