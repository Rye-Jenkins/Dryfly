const { app, BrowserWindow, ipcMain, dialog, powerSaveBlocker } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const crypto = require("node:crypto");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { Atem } = require("atem-connection");
const { startRemote } = require("./remote");
const { startUltraStudio } = require("./ultrastudio");
const { startServer } = require("./server");
const { fieldsOf, controlsOf } = require("./template");
const lottie = require("./lottie");
const { checkLook } = require("./look-check");
const { checkThemes } = require("./theme-check");
const { checkStingers, OPTIONS: STINGER_OPTIONS, SHAPES: STINGER_SHAPES, MOTIONS: STINGER_MOTIONS } = require("./stinger-check");
const deckFonts = require("./deck-fonts");
const { keysOf, keyOnAir } = require("./atem-keys");
const { companionPage, showList } = require("./companion-export");
const { createHistory } = require("./history");
const sheets = require("./sheet");
const { readManifest } = require("./ograf");
const { snapshot, take, clear, step, stepped, stepText, runVideo, cueRunner, find, standbyAfter, openProject } = require("./show");

// The show: where the presenter's slides sit, and the graphics in the cart. Saved between launches.
// A cart item is an Overlay50 graphic ({ type, theme, palette, fields }), a look from looks/ ({ look, fields }) or an
// imported image ({ image: file name, width, height, fields: { name, align } }), or an imported video
// ({ video: file name, width, height, duration in seconds, volume in percent, wayIn and wayOut: animation
// ids, headStinger and tailStinger: stinger ids or null, holdStart and holdEnd: seconds its first and last frames
// stay still, holdUntilCleared: its last frame stays until Clear,
// inPoint and outPoint: seconds it plays from and to (set in the trim window), fps: its frame rate as measured there,
// fadeIn and fadeOut: its sound fades up over its first half second and down over its last, loadAt: seconds into the
// file the next Take starts from, used once, fields: { name, align } }). A video's run (show.js runVideo)
// says when it starts and goes; its sound plays out of this Mac from the control window, never from the program page.
// A presentation ({ presentation: name, path: its built deck's index.html, deckKey: the secret its folder is served
// under, stops and at: see show.js }) is a Presenter.js deck the operator steps; it runs sandboxed on the program page.
// An OGraf graphic ({ ograf: { name, main, steps, fields } (src/ograf.js), path: its manifest, deckKey, at: its step })
// is someone else's web component, run sandboxed like a presentation, by src/ograf.html.
// Images, videos and sounds link to their files where they are ("path"; a sound's "file"), so nothing is copied but a
// PDF's first page, made into a PNG in images/. Graphics added before linking keep their copy in images/ or videos/.
// "missing" marks one whose file isn't there now: it can't be taken until it's relinked or the file is back.
// "air" is the copy on air, so edits wait for Take or Update. "hold" is seconds on air before it clears itself.
// Cues fire several graphics at once: { name, actions: [{ item, do: "take" | "clear" }], slides, animation, wait, next: "go" | "continue" | "follow" },
// and can play a stinger first ({ stinger: id }), with the graphics changing at its cut.
// Stingers are Stinger50 looks ({ look, variation, colours, head, sub, tag }); the control window adds cutAt and length in seconds.
// A stinger's sound plays out of this Mac from the control window, from its first frame: "sound" is a bundled one from
// stinger-sounds/ (a look's id) or null, "soundFile" the operator's own file, linked where it is, and "soundVolume" in percent (none is 70).
// "switcher" is the ATEM Dryfly cuts while a stinger covers the screen: its address and a calibration offset in ms.
// Sounds play out of this Mac from the control window: { id, name, file: its path, volume in percent }.
// "ultrastudio" sends the program out of the UltraStudio as fill and key; OBS can use the program page either way.
// "soundOffset" is ms every video's and stinger's sound waits, so it reaches air with its picture, which takes longer
// to get there; calibrated on the rig. A video with lockSync plays its sound with Web Audio and keeps its picture and
// sound on the clock as it plays (on for videos added since; see control.js addVideos); without it, both just start on the clock.
// Zones are where the slides can sit on the 1920 × 1080 program: { id, name, x, y, width, hidden, animation }, height
// following at 16:9. slides.position is a zone's id. Each zone names the animation the slides use to get there:
// { id, name, style: "slide" | "scale" | "fade" | "cut", duration in seconds, easing as CSS }.
const DEFAULT_ANIMATIONS = [
  { id: "slide", name: "Slide", style: "slide", duration: 0.7, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
  { id: "scale", name: "Scale", style: "scale", duration: 0.6, easing: "ease-in-out" },
  { id: "fade", name: "Fade", style: "fade", duration: 0.6, easing: "ease-in-out" },
  { id: "cut", name: "Cut", style: "cut", duration: 0, easing: "linear" },
];
const DEFAULT_ZONES = [
  { id: "full", name: "Full", x: 0, y: 0, width: 1920, hidden: false, animation: "slide" },
  { id: "left", name: "Left", x: 64, y: 205.2, width: 1190.4, hidden: false, animation: "slide" },
  { id: "right", name: "Right", x: 665.6, y: 205.2, width: 1190.4, hidden: false, animation: "slide" },
  { id: "corner", name: "Corner", x: 1203.2, y: 64, width: 652.8, hidden: false, animation: "slide" },
  { id: "off", name: "Off", x: -1254.4, y: 205.2, width: 1190.4, hidden: true, animation: "slide" },
];
const DEFAULT_SHOW = {
  ultrastudio: false,
  ultrastudioState: { state: "off", text: "" },
  keyState: { keys: [], onAir: null }, // the switcher's keys and whether switcher.key is on air (watchKey)
  soundOffset: 0,
  cues: [],
  stingers: [],
  sounds: [],
  switcher: { address: "", offset: 0, key: "" }, // key: the ATEM key carrying Dryfly's fill and key, "" when not watched
  standby: 0, // the cue GO fires next
  loaded: null, // a graphic's id the operator loaded: GO takes it before the next cue
  theme: { theme: "glass", palette: 0 }, // the show theme; a graphic with theme: null follows it
  themes: [], // the show's own themes (src/themes.js)
  slides: { url: "http://localhost:8080/?output", position: "full" },
  zones: DEFAULT_ZONES,
  animations: DEFAULT_ANIMATIONS,
  positions: [], // custom graphic positions: { id, name, x, y }
  cart: [
    { id: "g1", type: "lower", theme: null, palette: 0, fields: { name: "Presenter name", title: "Their title", align: "left" }, live: false },
    { id: "g2", type: "breaking", theme: "bulletin", palette: 0, fields: { kicker: "Breaking News", headline: "Your headline here", sub: "" }, live: false },
    { id: "g3", type: "live", theme: null, palette: 0, fields: { tag: "Live", text: "", align: "left" }, live: false },
  ],
};

// DRYFLY_DATA keeps a second copy's show apart, for trying changes beside the show copy (with DRYFLY_PORT)
if (process.env.DRYFLY_DATA) app.setPath("userData", path.resolve(process.env.DRYFLY_DATA));
// One Dryfly at a time: opening it again brings the open one forward instead of fighting it for the program's port
if (!app.requestSingleInstanceLock()) app.exit(0);
app.on("second-instance", () => {
  const control = BrowserWindow.getAllWindows().find((window) => window.isVisible() && window.getTitle() === "Dryfly");
  if (control) control.isMinimized() && control.restore(), control.focus();
});

// The app was called "Dry Fly" at first, so its saved show lived in a folder by that name; bring it across once
const OLD_DATA = path.join(app.getPath("appData"), "Dry Fly");
for (const file of ["show.json", "show.backup.json", "remote.json"]) {
  const from = path.join(OLD_DATA, file);
  const to = path.join(app.getPath("userData"), file);
  if (fs.existsSync(from) && !fs.existsSync(to)) fs.mkdirSync(path.dirname(to), { recursive: true }), fs.copyFileSync(from, to);
}

// Show safety: a log of what went wrong, kept beside the show for after it, and the app keeps running past an error
const logFile = () => path.join(app.getPath("userData"), "dryfly.log");
function log(...parts) {
  const line = `${new Date().toISOString()} ${parts.map((part) => (part instanceof Error ? part.stack : String(part))).join(" ")}\n`;
  console.error(line.trimEnd());
  try {
    fs.appendFileSync(logFile(), line);
  } catch {}
}
process.on("uncaughtException", (error) => log("Error:", error));
process.on("unhandledRejection", (error) => log("Error:", error));

let show;
let server;
const showFile = () => path.join(app.getPath("userData"), "show.json");
// Written beside, then renamed into place: a crash mid-write leaves the last whole file, never half a show
const writeSafely = (file, text) => (fs.writeFileSync(`${file}.tmp`, text), fs.renameSync(`${file}.tmp`, file));
const imagesDir = () => path.join(app.getPath("userData"), "images");
const videosDir = () => path.join(app.getPath("userData"), "videos");
const deckFontsDir = () => path.join(app.getPath("userData"), "deck-fonts"); // fonts downloaded for presentations
/** Where a graphic's, sound's or stinger's sound file is: its link, or its copy from before linking. */
const mediaFile = (item) => item.soundFile ?? item.file ?? item.path ?? (item.video ? path.join(videosDir(), item.video) : item.image ? path.join(imagesDir(), item.image) : null);

/**
 * Marks graphics, sounds and stingers whose file isn't there (moved, renamed, a drive unplugged), and clears the mark
 * when it's back. A stinger with its sound missing still plays, silently.
 */
function checkMedia() {
  let changed = false;
  for (const item of [...show.cart, ...show.sounds, ...show.stingers]) {
    const files = [mediaFile(item), item.videoFile].filter(Boolean); // a video stinger can have a sound file too
    const missing = files.some((file) => !fs.existsSync(file));
    if (Boolean(item.missing) !== missing) (changed = true), missing ? (item.missing = true) : delete item.missing;
  }
  if (changed) setShow(show);
}

// Spreadsheets graphics are filled from: file → { stamp, headings, rows } or { stamp, error }
const tables = new Map();
/** Reads a spreadsheet if it changed since it was last read. Returns whether it had. */
function readTable(file) {
  let stamp = "missing";
  try {
    const { mtimeMs, size } = fs.statSync(file);
    stamp = `${mtimeMs} ${size}`;
    if (tables.get(file)?.stamp === stamp) return false;
    if (size > 5e6) throw new Error("It's too big: keep it under 5 MB.");
    tables.set(file, { stamp, ...sheets.read(fs.readFileSync(file)) });
  } catch (error) {
    if (tables.get(file)?.stamp === stamp) return false;
    tables.set(file, { stamp, error: error.code === "ENOENT" ? "The file isn't there: it was moved, renamed or is on an unplugged drive." : error.message });
  }
  return true;
}
/** Fills one linked graphic from its spreadsheet as last read; its text stays if that can't be read. */
const fillFrom = (item) => Boolean(tables.get(item.sheet.path)?.rows) && sheets.fill(item, tables.get(item.sheet.path));
/** Reads the graphics' spreadsheets that changed, and fills the graphics again. Those set to go on air by themselves do. */
function checkTables() {
  const linked = show.cart.filter((item) => item.sheet);
  const files = [...new Set(linked.map((item) => item.sheet.path))].filter(readTable);
  if (!files.length) return;
  for (const item of linked) if (files.includes(item.sheet.path) && fillFrom(item) && item.live && item.sheet.auto) actions.update(item);
  setShow(show);
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send("tables", Object.fromEntries(tables));
}

// Shows saved before a part was added get that part's defaults
const withDefaults = (saved) => ({
  cues: [],
  stingers: [],
  sounds: [],
  switcher: { address: "", offset: 0 },
  theme: { theme: "glass", palette: 0 },
  themes: [],
  zones: DEFAULT_ZONES,
  animations: DEFAULT_ANIMATIONS,
  positions: [], // custom graphic positions: { id, name, x, y }
  ...saved,
});

function loadShow() {
  try {
    const saved = withDefaults(JSON.parse(fs.readFileSync(showFile(), "utf8")));
    // Nothing is on air when the app opens
    return {
      ...saved,
      standby: 0,
      loaded: null,
      playing: null,
      switcherState: "off",
      keyState: { keys: [], onAir: null },
      ultrastudioState: { state: "off", text: "" },
      cart: saved.cart.map((item) => ({ ...item, live: false, run: null })),
    };
  } catch (error) {
    // A show that's there but can't be read is kept aside, not saved over, so it can be put back by hand
    if (fs.existsSync(showFile())) {
      const kept = showFile().replace(/\.json$/, `.damaged-${Date.now()}.json`);
      try {
        fs.renameSync(showFile(), kept);
        log(`Couldn't read the show (${error.message}); kept it as ${path.basename(kept)} and started a new one`);
      } catch {}
    }
    return structuredClone(DEFAULT_SHOW);
  }
}

// Projects: shows saved by name, one file each in projects/, ready to open. The open one (show.project) saves as it changes.
const projectsDir = () => path.join(app.getPath("userData"), "projects");
const projectFile = (name) => path.join(projectsDir(), `${String(name).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}.json`);
function projects() {
  fs.mkdirSync(projectsDir(), { recursive: true });
  const names = fs.readdirSync(projectsDir()).filter((file) => file.endsWith(".json")).map((file) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(projectsDir(), file), "utf8")).project;
    } catch {
      return null; // a damaged file isn't offered
    }
  });
  return { projects: names.filter(Boolean).sort((a, b) => a.localeCompare(b)), current: show.project ?? null };
}

let saveTimer = null; // a save is on its way
/** Writes the show, and its project, to disk now. Throws when it can't. */
function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  const text = JSON.stringify(show, null, 2);
  writeSafely(showFile(), text);
  if (show.project) fs.mkdirSync(projectsDir(), { recursive: true }), writeSafely(projectFile(show.project), text);
}

// Undo and redo: every edit made in Dryfly's own windows is a step
const history = createHistory();
/** Changes the show in place as one undoable edit. */
function edited(change) {
  const before = structuredClone(show);
  change();
  history.record(before, show);
  setShow(show);
}
const firedCues = new Map(); // removed cue's id → whether GO had passed it, for when it's put back
/** Puts an edited show in use. What's on air, the slides' place and the next cue stay as they are: only the actions change them. */
function applyEdit(next) {
  for (const item of next.cart) {
    const current = graphic(item.id);
    Object.assign(item, current ? { live: current.live, air: current.air, takenAt: current.takenAt, run: current.run, at: current.at } : { live: false, run: null });
  }
  for (const item of next.cart) if (item.sheet) fillFrom(item); // an undone edit can bring back text from before the file changed
  const { playing, switcherState, ultrastudioState, keyState, lastCue } = show;
  const loaded = next.cart.some((item) => item.id === show.loaded) ? show.loaded : null; // a removed graphic can't stay loaded
  show.cues.forEach((cue, index) => next.cues.some((entry) => entry.id === cue.id) || firedCues.set(cue.id, index < show.standby));
  const standby = standbyAfter(show.cues, show.standby, next.cues, firedCues);
  setShow({ ...next, slides: { ...next.slides, position: show.slides.position, animation: show.slides.animation }, standby, loaded, lastCue, playing, switcherState, ultrastudioState, keyState });
  checkMedia();
}
/** Undoes the last edit, or redoes the last one undone. Never takes a graphic off air: says to clear it first. */
function undo(redo) {
  const found = history.peek(show, redo);
  if (!found) return null;
  const lost = show.cart.find((item) => item.live && !found.show.cart.some((entry) => entry.id === item.id));
  if (lost) return { error: `${redo ? "Redoing" : "Undoing"} this would remove ${lost.title || "a graphic"} while it's on air. Clear it first.` };
  history.moved(redo);
  applyEdit(found.show);
  return { list: found.step.list, id: found.step.id };
}

function setShow(next) {
  show = next;
  // Videos just taken or cleared get their start and end; their stingers play without cutting the switcher
  const play = (id) => playStinger(show.stingers.find((entry) => entry.id === id) ?? null, false);
  for (const item of show.cart) if (item.video) runVideo(item, Date.now() + PREROLL, play);
  // Saved a moment later, once for a whole drag or burst of typing: writing the files holds up the output's frames
  saveTimer ??= setTimeout(() => {
    try {
      saveNow();
    } catch (error) {
      log("Couldn't save the show:", error); // the next change tries again
    }
  }, 250);
  server.broadcast(show);
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send("show", show, history.state());
  scheduleHolds();
}

// Everything waiting to happen: timed graphics clearing themselves, cue waits and auto-follows. Stop all cancels them.
const pending = new Map();
function later(key, seconds, run) {
  if (pending.has(key)) return;
  pending.set(key, setTimeout(() => (pending.delete(key), run()), Math.max(0, seconds * 1000)));
}
function cancelAll() {
  for (const timer of pending.values()) clearTimeout(timer);
  pending.clear();
}

/** Clears each timed graphic "hold" seconds after it was taken; taking it again starts a new timer. */
function scheduleHolds() {
  for (const item of show.cart) {
    // A video clears itself at its end. Its tail stinger starts early, so the stinger's cut lands on the last frame.
    const run = item.run;
    if (item.live && run?.endAt && !item.holdUntilCleared) {
      const tail = show.stingers.find((entry) => entry.id === item.tailStinger);
      later(`end:${item.id}:${run.startAt}`, (run.endAt - PREROLL - Date.now()) / 1000 - (tail?.cutAt ?? 0), () => {
        const current = graphic(item.id);
        if (current?.live && current.run === run && !current.holdUntilCleared) (run.ending = true), clear(current), setShow(show);
      });
    }
    const { takenAt } = item;
    const hold = item.live ? item.air?.hold : 0; // the one on air: an edit to it waits for Update
    if (!(hold > 0)) continue;
    later(`hold:${item.id}:${takenAt}:${hold}`, hold - (Date.now() - takenAt) / 1000, () => {
      const current = graphic(item.id);
      if (current?.live && current.takenAt === takenAt && current.air?.hold === hold) clear(current), setShow(show);
    });
  }
}

const graphic = (id) => show.cart.find((item) => item.id === id);

// The switcher: Dryfly talks to the ATEM itself, so the cut lands on the stinger's covered frames with no hop
// through Companion. switcherState is off (no address), connecting, connected or lost (it keeps retrying).
let atem = null;
let atemAddress = "";
function setSwitcher(state) {
  show.switcherState = state;
  setShow(show);
}
function connectSwitcher() {
  const address = show.switcher.address.trim();
  if (address === atemAddress) return;
  atemAddress = address;
  atem?.destroy().catch(() => {});
  atem = null;
  show.keyState = { keys: [], onAir: null };
  setSwitcher(address ? "connecting" : "off");
  if (!address) return;
  const mine = (atem = new Atem({ disableMultithreaded: true }));
  mine.on("connected", () => atem === mine && (watchKey(mine.state), setSwitcher("connected")));
  mine.on("disconnected", () => atem === mine && ((show.keyState = { ...show.keyState, onAir: null }), setSwitcher("lost")));
  mine.on("stateChanged", (state) => atem === mine && watchKey(state, true));
  mine.on("error", (message) => log("Switcher:", message));
  mine.connect(address).catch(() => atem === mine && setSwitcher("lost"));
}

/**
 * The switcher's keys, and whether the one carrying Dryfly (show.switcher.key) is on air, so the control window can
 * warn when graphics are up but the ATEM isn't showing them. Told to the windows only when it changes: the ATEM
 * reports state many times a second during a transition.
 */
function watchKey(state, tell = false) {
  const next = { keys: keysOf(state), onAir: show.switcher.key ? keyOnAir(state, show.switcher.key) : null };
  if (JSON.stringify(next) === JSON.stringify(show.keyState)) return;
  show.keyState = next;
  if (tell) setShow(show);
}

// The UltraStudio output runs while show.ultrastudio is on
let stopUltraStudio = null;
function applyUltraStudio() {
  if (Boolean(stopUltraStudio) === Boolean(show.ultrastudio)) return;
  if (stopUltraStudio) stopUltraStudio(), (stopUltraStudio = null), (show.ultrastudioState = { state: "off", text: "" }), setShow(show);
  else stopUltraStudio = startUltraStudio({ url: server.programUrl, log, onState: (state, text) => {
    // Unchanged, no broadcast: each one redraws the control window, and one landing mid-click loses the click
    if (show.ultrastudioState?.state === state && show.ultrastudioState?.text === text) return;
    show.ultrastudioState = { state, text };
    setShow(show);
  } });
}

const PREROLL = 100; // ms between deciding to play and the first frame, so the program page has the news in time
const refuse = (message) => Object.assign(new Error(message), { status: 409 });
/**
 * Plays a stinger and, with a switcher set, cuts it in the middle of the frames where the stinger covers everything.
 * Refuses when a switcher is set but not connected: a stinger with no cut under it would just flash over the show.
 * With no switcher set it plays without cutting, for trying looks out. Returns when (ms) the cut lands.
 * A video's stingers pass cut false: they only cover the video coming and going, so they never cut the switcher.
 */
function playStinger(stinger, cut = true) {
  if (!stinger) return null;
  if (show.playing && Date.now() < show.playing.endsAt) throw refuse("A stinger is already playing. Try again when it ends.");
  if (stinger.videoFile && !fs.existsSync(stinger.videoFile)) throw refuse(`Can't play ${stinger.title || "that stinger"}: its video is missing from ${stinger.videoFile}. Relink it in Dryfly.`);
  if (cut && show.switcher.address && show.switcherState !== "connected") throw refuse(`Not connected to the switcher at ${show.switcher.address}, so the stinger won't play: nothing would cut under it.`);
  const startAt = Date.now() + PREROLL;
  show.playing = { id: stinger.id, startAt, endsAt: startAt + stinger.length * 1000 };
  const cutAt = startAt + stinger.cutAt * 1000 + (Number(show.switcher.offset) || 0);
  // Not in "pending": Clear all must never cancel a cut the director is already watching for
  // shortcut: a Node timer can land a millisecond or two late; fine at 59.94 (16.7 ms a frame), revisit if cuts look early or late
  setTimeout(() => setShow(show), show.playing.endsAt - Date.now() + 50); // tell the windows it's over
  if (!cut) return startAt + stinger.cutAt * 1000; // drawn on the program page itself, so no switcher offset
  if (show.switcher.address) setTimeout(() => atem?.cut(0).catch((error) => log("Cut failed:", error)), cutAt - Date.now());
  return cutAt;
}

/** Takes a graphic, unless its linked file is missing: nothing would show. */
function takeLinked(item) {
  if (item.missing) throw refuse(`Can't take ${item.title || "that graphic"}: its file is missing from ${mediaFile(item)}. Relink it in Dryfly.`);
  take(item, Date.now(), show);
}

const { go, fireCueNow } = cueRunner({ getShow: () => show, later, playStinger, takeItem: takeLinked, changed: () => setShow(show) });

/** Everything that changes what's on air, by name: the control window and Companion both go through these. */
const actions = {
  toggle: (item) => (item.live ? clear(item) : takeLinked(item)),
  take: (item) => takeLinked(item),
  clear: (item) => clear(item),
  next: (item) => step(item, 1),
  previous: (item) => step(item, -1),
  jump: ({ item, by }) => step(item, by), // the control window's slide grid: any number of stops either way
  update: (item) => item.live && (item.air = snapshot(item, show)),
  // "animation" overrides the zone's own for this one move (Companion's ?animation=); anything else moving the slides clears it
  place: ({ position, animation = null }) => Object.assign(show.slides, { position, animation }),
  standby: (index) => (show.standby = Math.max(0, Math.min(index, show.cues.length))),
  fire: (index) => fireCueNow(show.cues[index], false), // out of order, like the cue's own Fire: the list stays put
  load: (item) => (show.loaded = item?.id ?? null), // null unloads
  // Clear all takes videos off at once, with no tail stingers
  stop: () => (cancelAll(), show.cart.forEach((item) => (item.run && item.run.outAt === null && Object.assign(item.run, { outAt: Date.now() }), clear(item)))),
  go,
  play: (stinger) => playStinger(stinger),
};
function run(name, value) {
  actions[name](value);
  setShow(show);
}

/** A remote command, with its graphic or cue found by number, id or name. Throws a message Companion shows. */
function runRemote(name, ref, animationRef) {
  if (["toggle", "take", "clear", "update", "next", "previous", "load"].includes(name)) {
    const item = find(show.cart, ref, (entry) => entry.title);
    if (!item) throw new Error(`No graphic called ${ref}. Use its number, id or name from Dryfly's Companion panel.`);
    if ((name === "next" || name === "previous") && !stepped(item)) throw new Error(`${item.title || ref} has no steps.`);
    return run(name, item);
  }
  if (name === "move") {
    const item = find(show.cart, ref, (entry) => entry.title);
    if (!item?.presentation && !item?.model) throw new Error(`No presentation or 3D model called ${ref}. Use its number, id or name from Dryfly's Companion panel.`);
    const zone = find(show.zones, animationRef, (entry) => entry.name);
    if (!zone) throw new Error(`No slides zone called ${animationRef}. Use its number, id or name from Dryfly's Companion panel.`);
    item.zone = zone.id;
    return setShow(show);
  }
  if (name === "play") {
    const stinger = find(show.stingers, ref, (entry) => entry.title);
    if (!stinger) throw new Error(`No stinger called ${ref}. Use its number, id or name.`);
    return run(name, stinger);
  }
  if (name === "place") {
    const zone = find(show.zones, ref, (entry) => entry.name);
    if (!zone) throw new Error(`No slides zone called ${ref}. Use its number, id or name from Dryfly's Companion panel.`);
    const animation = animationRef == null ? null : find(show.animations, animationRef, (entry) => entry.name);
    if (animation === undefined) throw new Error(`No animation called ${animationRef}. Use its number, id or name.`);
    return run(name, { position: zone.id, animation: animation?.id });
  }
  if (name === "fire" || name === "standby") {
    const index = show.cues.indexOf(find(show.cues, ref, (cue) => cue.name));
    if (index < 0) throw new Error(`No cue called ${ref}. Use its number, id or name.`);
    return run(name, index);
  }
  run(name, ref);
}

/** What Companion can read back to light up buttons. */
function status() {
  const next = show.cues[show.standby];
  const loaded = show.cart.findIndex((item) => item.id === show.loaded);
  const zone = show.zones.findIndex((entry) => entry.id === show.slides.position);
  return {
    onAir: show.cart.map((item, index) => ({ number: index + 1, id: item.id, name: item.title ?? "", live: Boolean(item.live), ...(item.ograf && stepped(item) ? { step: stepText(item) } : item.presentation ? { step: stepText(item), zone: item.zone ?? "full" } : item.model ? { zone: item.zone ?? "full" } : {}) })).filter((item) => item.live),
    next: next ? { number: show.standby + 1, id: next.id, name: next.name } : null,
    loaded: loaded < 0 ? null : { number: loaded + 1, id: show.loaded, name: show.cart[loaded].title ?? "" }, // what GO takes before the next cue
    slides: show.slides.position,
    zone: zone < 0 ? null : { number: zone + 1, id: show.zones[zone].id, name: show.zones[zone].name },
    stinger: show.playing && Date.now() < show.playing.endsAt ? show.stingers.find((s) => s.id === show.playing.id)?.title ?? "" : null,
    switcher: show.switcherState,
    key: show.switcher.key ? show.keyState?.onAir ?? null : null, // whether the ATEM key carrying Dryfly is on air
  };
}

// The director page's TAKE button picture (Generic HTTP's Image from URL feedback polls it): what GO takes next.
// Drawn on a canvas in a hidden window, and only again when it changes, since Companion asks every second.
let takeWindow = null;
let takeDrawn = { key: null, png: null };
function takePicture() {
  const loaded = graphic(show.loaded);
  const cue = show.cues[show.standby];
  const [label, name, colour] = loaded ? ["LOADED", loaded.title || "Graphic", "#2a7a3b"] : cue ? [`CUE ${show.standby + 1}`, cue.name || "Cue", "#1f4a2b"] : ["", "Nothing next", "#2a2d33"];
  const key = JSON.stringify([label, name, colour]);
  if (takeDrawn.key === key) return takeDrawn.png;
  takeWindow ??= new BrowserWindow({ show: false, width: 100, height: 100, webPreferences: { offscreen: true } });
  const draw = (label, name, colour) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 288, height: 288 });
    const c = canvas.getContext("2d");
    c.fillStyle = colour;
    c.fillRect(0, 0, 288, 288);
    c.fillStyle = "#fff";
    c.textAlign = "center";
    c.font = "600 34px -apple-system, Helvetica, sans-serif"; // the button's own text, TAKE, sits small above
    c.fillText(label, 144, 104);
    c.font = "700 52px -apple-system, Helvetica, sans-serif";
    const lines = [""]; // the name, wrapped to three lines, the last cut short
    for (const word of name.split(/\s+/)) {
      const line = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (c.measureText(line).width <= 268 || !lines.at(-1)) lines[lines.length - 1] = line;
      else lines.push(word);
    }
    if (lines.length > 3) lines.splice(3), (lines[2] += "…");
    lines.forEach((line, index) => c.fillText(line, 144, 164 + index * 54, 268));
    return canvas.toDataURL("image/png");
  };
  const png = (takeWindow.webContents.getURL() ? Promise.resolve() : takeWindow.loadURL("about:blank"))
    .then(() => takeWindow.webContents.executeJavaScript(`(${draw})(${JSON.stringify(label)}, ${JSON.stringify(name)}, ${JSON.stringify(colour)})`))
    .then((url) => Buffer.from(url.split(",")[1], "base64"));
  takeDrawn = { key, png };
  png.catch(() => (takeDrawn = { key: null, png: null })); // try again next time
  return png;
}

// Remote control settings: off until turned on, with a key only this Mac and the director's Companion know
const remoteFile = () => path.join(app.getPath("userData"), "remote.json");
const REMOTE_PORT = 4849;
let remote = null; // the listening server while remote control is on
let remoteSettings;
function loadRemoteSettings() {
  try {
    return JSON.parse(fs.readFileSync(remoteFile(), "utf8"));
  } catch {
    return { enabled: false, key: crypto.randomBytes(18).toString("base64url") };
  }
}
async function applyRemote() {
  writeSafely(remoteFile(), JSON.stringify(remoteSettings, null, 2));
  if (remote && !remoteSettings.enabled) remote.close(), (remote = null);
  if (!remote && remoteSettings.enabled) {
    remote = await startRemote({ port: REMOTE_PORT, getKey: () => remoteSettings.key, act: runRemote, status, list: () => showList(show), takePicture }).catch((error) => {
      remoteSettings.enabled = false;
      remoteSettings.error = `Couldn't start remote control on port ${REMOTE_PORT}: ${error.message}`;
      return null;
    });
  }
  if (remote) delete remoteSettings.error;
}
/** Where Companion can reach this Mac: its network name and addresses. */
function remoteInfo() {
  const addresses = Object.values(os.networkInterfaces()).flat().filter((a) => a.family === "IPv4" && !a.internal).map((a) => a.address);
  const host = os.hostname().replace(/\.local$/, "");
  return { ...remoteSettings, port: REMOTE_PORT, hosts: [`${host}.local`, ...addresses] };
}

// Looks: HTML files in looks/, each with the fields its {{placeholders}} ask for and the controls its marked CSS variables make
// The bundled looks come with Dryfly; the operator's own are saved in its data folder (inside Dryfly.app nothing can be
// written), and one of theirs with a bundled look's name is used instead of it
const LOOKS = path.join(__dirname, "..", "looks");
const ownLooks = () => path.join(app.getPath("userData"), "looks");
const lookFile = (name) => [ownLooks(), LOOKS].map((folder) => path.join(folder, name)).find((file) => fs.existsSync(file));
// A .json file is a Lottie look (src/lottie.js); one that can't go to air is left out of the list
const listLooks = () =>
  [...new Set([LOOKS, ownLooks()].flatMap((folder) => (fs.existsSync(folder) ? fs.readdirSync(folder) : [])))].sort().flatMap((file) => {
    const text = fs.readFileSync(lookFile(file), "utf8");
    if (file.endsWith(".html")) return [{ name: file.slice(0, -5), fields: fieldsOf(text), controls: controlsOf(text) }];
    if (!file.endsWith(".json")) return [];
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {}
    const why = lottie.problem(data);
    // shortcut: a refused Lottie look is only logged; show it in Add graphic with the reason if operators add their own
    if (why) return console.warn(`Leaving out ${file}: ${why}`), [];
    return [{ name: file.slice(0, -5), lottie: true, fields: lottie.fieldsOf(data), controls: [] }];
  });

// The Claude window: a chat with Claude Code on this Mac, signed in as the operator, that makes themes (presets for every
// built-in graphic) and looks (one-off graphics). Only the operator's words, the pictures they attach and the draft being
// refined go to Claude, never the show. Dryfly's design guide (design/*.md) rides along with the rules.
const FONTS = [...new Set([...fs.readFileSync(path.join(__dirname, "..", "fonts", "fonts.css"), "utf8").matchAll(/font-family:\s*'([^']+)'/g)].map((m) => m[1]))];
// The engine only attaches itself to a window; run it in a sandbox for the built-in themes' settings
const ENGINE = (() => {
  const sandbox = { window: {} };
  require("node:vm").runInNewContext(fs.readFileSync(path.join(__dirname, "overlay50-engine.js"), "utf8"), sandbox);
  return sandbox.window.LTE;
})();
const BUILT_INS = Object.keys(ENGINE.THEMES);
const STINGER_SOUNDS = fs.readdirSync(path.join(__dirname, "..", "stinger-sounds")).filter((file) => file.endsWith(".wav")).map((file) => file.slice(0, -4));
// Stinger50's text styles: each of its looks lays out the words its own way, and a Claude stinger borrows one
// Stinger50 and src/stinger.js in a sandbox: the looks, and the timing a stinger saved here needs (the control window adds
// it to the stingers it saves, but a Claude stinger is saved here)
const STINGER_ENGINE = (() => {
  const sandbox = { document: {} };
  sandbox.window = sandbox; // stinger.js reads Stinger50 as a global
  for (const file of ["stinger50-engine.js", "stinger.js"]) require("node:vm").runInNewContext(fs.readFileSync(path.join(__dirname, file), "utf8"), sandbox);
  return sandbox;
})();
const STINGER_LOOKS = STINGER_ENGINE.Stinger50.THEMES;
const STINGER_TEXT = STINGER_LOOKS.filter((look) => !look.custom).map((look, index) => `${index} ${look.name}`);
const STINGER_CUSTOM = STINGER_LOOKS.findIndex((look) => look.custom); // the Custom Builder look a Claude stinger plays in
const example = (id) => {
  const { pals, gf, cat, ...theme } = ENGINE.THEMES[id];
  return JSON.stringify({ ...theme, from: id });
};
const guide = (name) => {
  try {
    return fs.readFileSync(path.join(__dirname, "..", "design", `${name}.md`), "utf8").trim();
  } catch {
    return ""; // the guide is advice: without it Claude still has the rules
  }
};
function chatRules() {
  const parts = [
    `You are the designer inside Dryfly, a Mac app that puts live broadcast graphics over video. You chat with the operator to make and refine two kinds of design.
Reply with one or two short plain sentences about what you made or changed (no Markdown, no lists), then the design in fenced blocks as described below. Nothing after the blocks.

THEMES. When they ask for a preset, theme, style or look for the show (not one particular graphic), make themes: settings that restyle every built-in graphic (lower thirds, pull quotes, banners, coming-up lists and more), drawn by Dryfly's engine. Each theme is one block that starts \`\`\`theme and holds only JSON:
{"name": "2–3 words", "note": "under 10 words", "from": built-in id closest in feel, "f": {"d": display font, "dw": weight, "b": body font, "bw": weight, "up": uppercase display true/false, "ds": display scale 0.7–1.3, "bs": body scale 0.8–1.4}, "c": {"main", "mainText", "alt", "altText", "accent", "accentText", "sub", optional "stroke"}, "shape": one of square, slant, round, tab, pill, glass, pixel, "anim": one of wipe, fade, slide, rise, pop, steps, flip, optional "stripe", "shadow", "edge", "rule": true, optional "gap": 0–24}
main is the panel behind the headline, alt the second panel, accent the tag or stripe, sub the smaller text; each *Text is the ink on it. Colours are #rrggbb or rgba(r,g,b,a); main and accent may be a two-colour gradient array; alt may be "none".
Built-in ids for "from": ${BUILT_INS.join(", ")}. Two built-in themes as examples:
${example("network")}
${example("glass")}
For a new theme request, make three themes in three clearly different directions, each its own block. When they are refining one theme, change that one and send back one block, unless they ask for options.

STINGERS. When they ask for a stinger (a full-screen transition that covers the picture while the switcher cuts underneath), make stingers, drawn by Dryfly's stinger engine from builder settings. Each stinger is one block that starts \`\`\`stinger and holds only JSON:
{"name": "2–3 words", "head": "big words on it, short", "sub": "smaller line, optional", "tag": "tiny label, optional", "seconds": 1.5–4 (2.5 is usual; it covers the screen at the middle), "sound": one of ${STINGER_SOUNDS.join(", ")} or "none",
 "colors": {"bg": the full-cover colour, "c1", "c2", "c3": the moving layers, "text": the words}, all #rrggbb,
 "fonts": {"head": font, "headWeight": weight, "sub": font, "subWeight": weight, "upper": true/false},
 "builder": {"mode": "stripes" | "grid" | "single",
   "shape": for grid one of ${STINGER_SHAPES.grid.join(", ")}; for single one of ${STINGER_SHAPES.single.join(", ")}; stripes have no shape,
   "motion": for stripes one of ${STINGER_MOTIONS.stripes.join(", ")}; for grid one of ${STINGER_MOTIONS.grid.join(", ")}; for single grow,
   "dir": ${STINGER_OPTIONS.dir.join(", ")}, "order": ${STINGER_OPTIONS.order.join(", ")}, "exit": continue (carries on off the far side) or retrace (goes back the way it came), "exitOrder": same or reverse,
   "ease": ${STINGER_OPTIONS.ease.join(", ")}, "edge" (stripes' leading edge): ${STINGER_OPTIONS.edge.join(", ")}, "coloring": ${STINGER_OPTIONS.coloring.join(", ")}, "baseFill": ${STINGER_OPTIONS.baseFill.join(", ")}, "outline": none, base or all, "texture": ${STINGER_OPTIONS.texture.join(", ")},
   numbers: "density" 0–1 (how many stripes or tiles), "tilt" -60–60 degrees, "stagger" 0–0.9, "jitter" 0–1, "spin" -360–360, "layers" 0–3 (coloured layers before the cover), "lag" 0–0.3 between layers, "outlineW" 0–30, "shadow" 0–1, "gap" 0–0.7, "round" 0–1, "bend" 0–1, "uneven" 0–1, "zoom" 0–0.2, "copies" 1–4, "ox"/"oy" 0–1 (where single shapes and "center" orders start),
   true/false: "alt" (alternate stripes come from the other side), "brick" (offset grid rows),
   "textStyle": how the words are laid out, borrowed from a built-in stinger: ${STINGER_TEXT.join(", ")}}}
For a new stinger request, make three stingers in three clearly different directions. When they are refining one, change that one and send back one block, unless they ask for options. Match a stinger to the show's theme if they've made one in this chat.

LOOKS. When they ask for one particular graphic that the built-in ones can't do (a countdown, a score bug, a special title), make a look: one block that starts \`\`\`look and holds its HTML.
A look is one or more <style> blocks followed by exactly one root element. It is drawn over video on a transparent 1920 × 1080 stage: position the root absolutely, sizes in px, keep it inside the safe area 96 px from each edge, and leave everything outside the graphic transparent.
Text the operator types goes in {{placeholders}}, like {{name}} and {{title}}: lowercase words with hyphens. Every piece of changeable text is a placeholder.
The way in: CSS animations on the root and its children play when the look is taken (use fill-mode both, under 1 second).
The way out: when it is cleared, the root's parent gets the class "out". Write ".out .your-root-class { animation: ... }" rules that animate it away in under 1 second.
Because it goes to air: no <script>, no on… attributes, no iframes, no links, no images or fonts or anything else loaded from a file or web address. Draw with CSS (gradients, borders, shadows, clip-path) and inline <svg> without xmlns.
Give the operator a few controls: declare CSS variables on the root, each followed by a marker comment, and use them. Colours are written as #rrggbb and marked /* @colour Label */; numbers are a number with its unit, like 52px or 0.6s, marked /* @number Label */. Offer the main colours, the main text size and the entrance time; keep it to six or fewer, and the look must work at its defaults.
Start every class and @keyframes name with one short prefix of your own, so the look can't clash with others; never style html, body, *, or ids.
Here is an example look:
${fs.readFileSync(path.join(LOOKS, "lower-third.html"), "utf8")}

Fonts on this Mac, the only ones you may use, in themes and looks: ${FONTS.join(", ")}.
If they attach a picture, take colours, mood and type style from it; the picture itself never goes on air.
If what they ask isn't clear, make your best guess and say in your sentence what you assumed.
Before you answer, check: text is readable over busy video (strong contrast between each colour and its ink), nothing leaves the safe area, default-length text fits, a look's way out is shorter than its way in, and each new option is a different direction from the ones already shown in this chat.`,
  ];
  for (const [name, title] of [["broadcast", "On air"], ["type", "Type"], ["colour", "Colour"], ["motion", "Motion (for looks)"], ["stingers", "Stingers"], ["directions", "Style directions to draw on"]]) {
    const text = guide(name);
    if (text) parts.push(`DESIGN GUIDE: ${title}\n${text}`);
  }
  return parts.join("\n\n");
}

/** Runs Claude Code once with no tools, settings or MCP, outside the project, sending one message of text and pictures. */
function askClaude(content) {
  const places = [...(process.env.PATH ?? "").split(":"), "/opt/homebrew/bin", "/usr/local/bin", path.join(os.homedir(), ".local", "bin"), path.join(os.homedir(), ".claude", "local")];
  const cli = places.map((dir) => path.join(dir, "claude")).find((file) => fs.existsSync(file));
  if (!cli) return Promise.reject(new Error("Claude Code isn't installed on this Mac. Install it from claude.com/product/claude-code, run claude auth login in Terminal to sign in, then try again."));
  // No settings: the operator's own hooks, plugins and skills stay out of Dryfly's designs
  const args = ["-p", "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--system-prompt", chatRules()];
  // An app opened from the Finder has a short PATH, and Claude Code may need node from Homebrew
  // and finds its sign-in in the keychain by USER
  const env = { ...process.env, PATH: places.join(":"), USER: process.env.USER || os.userInfo().username };
  return new Promise((resolve, reject) => {
    const child = execFile(cli, args, { cwd: os.tmpdir(), env, timeout: 240000, maxBuffer: 32 * 1024 * 1024 }, (error, stdout, stderr) => {
      const result = stdout.split("\n").reverse().map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      }).find((event) => event?.type === "result");
      if (!error && result && !result.is_error) return resolve(String(result.result ?? ""));
      const said = `${stderr}\n${result?.result ?? ""}`;
      if (error?.killed) return reject(new Error("Claude took more than 4 minutes. Try again, or ask for something simpler."));
      if (/auth|log ?in|sign in|credential/i.test(said)) return reject(new Error("Claude Code isn't signed in on this Mac (its sign-in is separate from the Claude app's). Open Terminal, run claude auth login, sign in in the browser, then try again."));
      if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|network|offline|fetch failed|connection/i.test(said)) return reject(new Error("Couldn't reach Claude. Check this Mac is online, then try again."));
      reject(new Error(`Claude Code stopped: ${said.trim().split("\n")[0] || error?.message || "no reply"}`));
    });
    child.stdin.end(`${JSON.stringify({ type: "user", message: { role: "user", content } })}\n`);
  });
}

// One chat at a time, kept until New chat: what was asked, the pictures, and the drafts Claude last sent
const MAX_PICTURES = 4;
const NEW_CHAT = () => ({ asked: [], pictures: [], kind: null, drafts: [], pick: 0, log: [] }); // log: what the window shows, kept if it closes
let chat = NEW_CHAT();
let draft = ""; // the look draft, served to the preview (src/draft.html)

/** A turn: the operator's words and any new pictures, with the draft they picked. Returns Claude's sentence and its drafts. */
async function chatTurn({ text, pictures = [], pick = 0 }) {
  const words = String(text ?? "").trim();
  if (!words) return { error: "Say what you'd like." };
  chat.pictures = [...chat.pictures, ...pictures.filter((p) => /^image\/(png|jpeg|webp|gif)$/.test(p.type) && typeof p.data === "string")].slice(-MAX_PICTURES);
  chat.pick = chat.drafts[pick] ? pick : 0;
  const current = chat.drafts[chat.pick];
  const lines = [];
  if (chat.asked.length) lines.push(`Earlier in this chat they asked for:\n${chat.asked.map((said) => `- ${said}`).join("\n")}`);
  if (current) lines.push(chat.kind === "look" ? `The look being refined:\n\`\`\`look\n${current}\`\`\`` : `The ${chat.kind} they picked to refine:\n\`\`\`${chat.kind}\n${JSON.stringify(chat.kind === "stinger" ? asked(current) : current)}\n\`\`\``);
  if (chat.kind !== "look" && chat.drafts.length > 1) lines.push(`Other options already shown: ${chat.drafts.filter((_, i) => i !== chat.pick).map((t) => t.name).join(", ")}.`);
  lines.push(`Now they say: ${words}`);
  const content = [...chat.pictures.map((p) => ({ type: "image", source: { type: "base64", media_type: p.type, data: p.data } })), { type: "text", text: lines.join("\n\n") }];
  let reply;
  try {
    reply = await askClaude(content);
  } catch (error) {
    return { error: error.message };
  }
  chat.asked = [...chat.asked, words].slice(-12);
  const said = reply.replace(/```[\s\S]*?(```|$)/g, "").trim().slice(0, 600);
  chat.log.push({ role: "you", text: words }, ...(said ? [{ role: "claude-says", text: said }] : []));
  if (/```theme/.test(reply)) {
    const checked = checkThemes(reply, { fonts: FONTS, builtIns: BUILT_INS });
    if (checked.error) return { said, error: `Claude's theme can't be used: ${checked.error} Try again, or say it differently.` };
    Object.assign(chat, { kind: "theme", drafts: checked.themes.map((theme) => ({ ...base(theme.from), ...theme })), pick: 0 });
    return { said, kind: "theme", drafts: chat.drafts, skipped: checked.skipped };
  }
  if (/```stinger/.test(reply)) {
    const checked = checkStingers(reply, { fonts: FONTS, sounds: STINGER_SOUNDS });
    if (checked.error) return { said, error: `Claude's stinger can't be used: ${checked.error} Try again, or say it differently.` };
    Object.assign(chat, { kind: "stinger", drafts: checked.stingers, pick: 0 });
    return { said, kind: "stinger", drafts: chat.drafts, skipped: checked.skipped };
  }
  if (/```/.test(reply)) {
    const checked = checkLook(reply);
    if (checked.error) return { said, error: `Claude's graphic can't go to air: ${checked.error} Try again, or describe it differently.` };
    draft = checked.html;
    Object.assign(chat, { kind: "look", drafts: [draft], pick: 0 });
    return { said, kind: "look", drafts: chat.drafts, fields: fieldsOf(draft) };
  }
  return { said: said || "Claude didn't send a design back. Try saying it another way." };
}
/** A checked stinger back in the shape Claude writes, to show it what it's refining. */
function asked(stinger) {
  const { custom, colors, fonts, frames, ...words } = stinger;
  return { ...words, seconds: +(frames / 59.94).toFixed(2), colors, fonts: { head: fonts.fontHead, headWeight: fonts.wHead, sub: fonts.fontSub, subWeight: fonts.wSub, upper: fonts.upper }, builder: custom };
}
/** A built-in theme's settings without its palettes, for what a theme from Claude leaves out (like padding). */
function base(id) {
  const { pals, cat, gf, ...settings } = JSON.parse(JSON.stringify(ENGINE.THEMES[id]));
  return settings;
}

app.whenReady().then(async () => {
  // Run from source, the Dock icon is set here; Dryfly.app carries build/icon.icns
  if (!app.isPackaged) app.dock?.setIcon(path.join(__dirname, "..", "build", "icon.png"));
  // A show Mac must not sleep, dim or nap mid-show: held for as long as Dryfly is open
  powerSaveBlocker.start("prevent-display-sleep");
  show = loadShow();
  // A program page's timing of each video's picture, passed on for the editor's sync readout
  const onSync = (report) => BrowserWindow.getAllWindows().forEach((window) => window.webContents.send("sync", report));
  try {
    server = await startServer({ root: path.join(__dirname, ".."), getShow: () => show, getDraft: () => draft, images: imagesDir(), videos: videosDir(), fonts: deckFontsDir(), looks: ownLooks(), onSync });
  } catch (error) {
    log("Program server:", error);
    dialog.showErrorBox("Dryfly can't start", error.code === "EADDRINUSE" ? "Something else on this Mac is using port 4848, where Dryfly serves the program. Quit it and open Dryfly again." : error.message);
    return app.exit(1);
  }

  ipcMain.handle("show:get", () => ({ show, history: history.state(), programUrl: server.programUrl }));
  // Edits from the control window. What's on air, the slides' place and the next cue only change through the actions, so an edit sent just before a timer fires can't put a cleared graphic back on air.
  ipcMain.handle("show:set", (_event, next, own) => {
    if (!own) history.record(show, next); // "own": Dryfly's own tidying as it opens, not an edit
    applyEdit(next);
    if (atem && show.switcherState === "connected") watchKey(atem.state, true); // the key to watch may have changed
    connectSwitcher();
    applyUltraStudio();
  });
  ipcMain.handle("show:undo", (_event, redo) => undo(Boolean(redo)));
  ipcMain.handle("stinger:play", (_event, id) => {
    const stinger = show.stingers.find((entry) => entry.id === id);
    try {
      if (stinger) run("play", stinger);
    } catch (error) {
      return { error: error.message };
    }
  });
  // A stinger's sound for the control window to load ahead: bundled (a look's id, from stinger-sounds/) or its own file
  ipcMain.handle("stinger:sound", (_event, id) => {
    const stinger = show.stingers.find((entry) => entry.id === id);
    const file = stinger?.soundFile ?? (/^\w+$/.test(stinger?.sound ?? "") ? path.join(__dirname, "..", "stinger-sounds", `${stinger.sound}.wav`) : null);
    return file ? fs.promises.readFile(file).catch(() => null) : null;
  });
  // A video's own file, for its sound to be decoded for Locked sync
  ipcMain.handle("video:sound", (_event, id) => {
    const item = graphic(id);
    return item?.video ? fs.promises.readFile(mediaFile(item)).catch(() => null) : null;
  });
  ipcMain.handle("graphic:toggle", (_event, id) => {
    try {
      if (graphic(id)) run("toggle", graphic(id));
    } catch (error) {
      return { error: error.message };
    }
  });
  ipcMain.handle("graphic:step", (_event, id, by) => graphic(id) && stepped(graphic(id)) && Number.isInteger(by) && run("jump", { item: graphic(id), by }));
  // Takes a graphic, or takes it again: a video on air starts over, from its Load to time if it has one
  ipcMain.handle("graphic:take", (_event, id) => {
    try {
      if (graphic(id)) run("take", graphic(id));
    } catch (error) {
      return { error: error.message };
    }
  });
  ipcMain.handle("graphic:load", (_event, id) => run("load", graphic(id) ?? null));
  ipcMain.handle("graphic:update", (_event, id) => graphic(id) && run("update", graphic(id)));
  ipcMain.handle("slides:place", (_event, position) => run("place", { position }));
  ipcMain.handle("cue:standby", (_event, index) => run("standby", index));
  ipcMain.handle("stop", () => run("stop"));
  ipcMain.handle("cue:go", () => run("go"));
  ipcMain.handle("cue:fire", (_event, id) => {
    const cue = show.cues.find((entry) => entry.id === id);
    if (cue) fireCueNow(cue, false);
  });

  connectSwitcher();
  applyUltraStudio();
  checkMedia();
  setInterval(() => (checkMedia(), checkTables()), 2000); // shortcut: polls a few files; fine for a show's worth, use fs.watch if carts get huge
  remoteSettings = loadRemoteSettings();
  await applyRemote();
  ipcMain.handle("remote:get", remoteInfo);
  ipcMain.handle("remote:set", async (_event, change) => {
    if (change.enabled !== undefined) remoteSettings.enabled = Boolean(change.enabled);
    if (change.newKey) remoteSettings.key = crypto.randomBytes(18).toString("base64url");
    await applyRemote();
    const info = remoteInfo();
    for (const window of BrowserWindow.getAllWindows()) window.webContents.send("remote", info);
    return info;
  });
  // A Companion page of buttons for this show, saved where the operator picks, to import in Companion
  ipcMain.handle("companion:export", async (event, host, director) => {
    const info = remoteInfo();
    const name = `${show.project || "Dryfly"}${director ? " director" : ""}`;
    const { filePath } = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), { defaultPath: `${name}.companionconfig`, filters: [{ name: "Companion page", extensions: ["companionconfig"] }] });
    if (!filePath) return null;
    const base = `http://${info.hosts.includes(host) ? host : info.hosts[0]}:${info.port}`;
    fs.writeFileSync(filePath, JSON.stringify(companionPage({ show, base, key: info.key, name, director: Boolean(director) }), null, 2));
    return path.basename(filePath);
  });
  // The Companion window: setup and every command, one window, kept until closed
  let companion = null;
  ipcMain.handle("companion:open", () => {
    if (companion) return companion.focus();
    companion = new BrowserWindow({
      width: 720, height: 760, minWidth: 560, minHeight: 480, title: "Companion", backgroundColor: "#0e1013", titleBarStyle: "hiddenInset",
      webPreferences: { preload: path.join(__dirname, "preload.js") },
    });
    companion.loadFile(path.join(__dirname, "companion.html"));
    companion.on("closed", () => (companion = null));
  });
  // Sounds, images and videos link to the files picked, where they are. "one" picks a single file, for Relink.
  const pick = async (one, name, extensions) =>
    (await dialog.showOpenDialog({ properties: ["openFile", ...(one ? [] : ["multiSelections"])], filters: [{ name, extensions }] })).filePaths;
  const named = (from) => path.basename(from, path.extname(from));
  ipcMain.handle("sounds:add", async (_event, one) =>
    (await pick(one, "Sounds", ["wav", "mp3", "m4a", "aac", "aif", "aiff", "ogg", "flac"])).map((from) => ({ name: named(from), file: from })),
  );
  ipcMain.handle("table:pick", async () => {
    const [file] = await pick(true, "Spreadsheets (CSV)", ["csv", "tsv", "txt"]);
    return file ? { path: file, tables: (readTable(file), Object.fromEntries(tables)) } : null;
  });
  ipcMain.handle("tables:get", () => (checkTables(), Object.fromEntries(tables)));
  // A PDF's first page is made into a PNG by macOS's sips, keeping what's transparent, and that copy is kept in
  // images/: a PDF can't go to air as it is. A PDF point is a program pixel. Anything bigger than the program is fitted inside it.
  ipcMain.handle("images:add", async (_event, one) => {
    const filePaths = await pick(one, "Images", ["png", "pdf", "jpg", "jpeg"]);
    fs.mkdirSync(imagesDir(), { recursive: true });
    const sips = (...args) => promisify(execFile)("/usr/bin/sips", args).then(({ stdout }) => stdout);
    const images = [];
    for (const from of filePaths) {
      const pdf = path.extname(from).toLowerCase() === ".pdf";
      const copy = pdf ? crypto.randomBytes(6).toString("hex") + ".png" : null;
      const file = pdf ? path.join(imagesDir(), copy) : from;
      try {
        if (pdf) await sips("-s", "format", "png", from, "--out", file);
        const said = await sips("-g", "pixelWidth", "-g", "pixelHeight", file);
        const [width, height] = ["pixelWidth", "pixelHeight"].map((k) => Number(said.match(new RegExp(`${k}: (\\d+)`))?.[1]));
        if (!(width > 0 && height > 0)) throw new Error("no size");
        const fit = Math.min(1, 1920 / width, 1080 / height);
        images.push({ image: copy ?? path.basename(from), ...(pdf ? {} : { path: from }), name: named(from), width: width * fit, height: height * fit });
      } catch {
        if (pdf) fs.rmSync(file, { force: true });
        return { images, error: `Couldn't read ${path.basename(from)} as an image.` };
      }
    }
    return { images };
  });
  // The control window reads each video's size and length as it adds it
  ipcMain.handle("videos:add", async (_event, one) =>
    (await pick(one, "Videos", ["mp4", "mov", "m4v", "webm"])).map((from) => ({ video: path.basename(from), path: from, name: named(from) })),
  );
  // A 3D model: a glTF binary, linked where it is (a .gltf's separate files couldn't be served from one link)
  ipcMain.handle("models:add", async (_event, one) =>
    (await pick(one, "3D model (glTF binary)", ["glb"])).map((from) => ({ model: path.basename(from), path: from, name: named(from) })),
  );
  // A built Presenter.js deck: its index.html, linked where it is; its folder is served under a key only the show knows
  ipcMain.handle("presentations:add", async (_event, one) =>
    (await pick(one, "Built deck (index.html)", ["html"])).map((picked) => {
      const { file: from, error } = deckFonts.builtDeck(picked);
      if (error) return { error };
      const folder = path.dirname(from);
      const name = ["dist", "build"].includes(path.basename(folder)) ? path.basename(path.dirname(folder)) : path.basename(folder);
      return { presentation: name, path: from, deckKey: crypto.randomBytes(16).toString("hex") };
    }),
  );
  // An OGraf graphic: its manifest, linked where it is; its folder is served under a key, as a deck's is
  ipcMain.handle("ograf:add", async (_event, one) =>
    (await pick(one, "OGraf graphic (.ograf.json)", ["json"])).map((from) => {
      try {
        if (!from.endsWith(".ograf.json")) throw new Error("Pick the graphic's manifest: the file ending in .ograf.json.");
        return { ograf: readManifest(fs.readFileSync(from, "utf8")), path: from, deckKey: crypto.randomBytes(16).toString("hex") };
      } catch (error) {
        return { error: `Can't use ${path.basename(from)}. ${error.message}` };
      }
    }),
  );
  // Fonts a presentation links from the internet, and whether each is downloaded; downloading only when the operator asks
  const webFonts = (id) => {
    const item = graphic(id);
    let html = "";
    try {
      html = item?.presentation ? fs.readFileSync(item.path, "utf8") : "";
    } catch {}
    return deckFonts.webFonts(html).map((font) => ({ ...font, host: new URL(font.url).host, downloaded: deckFonts.downloaded(font.url, deckFontsDir()) }));
  };
  ipcMain.handle("presentation:fonts", (_event, id) => webFonts(id));
  ipcMain.handle("presentation:download-fonts", async (_event, id) => {
    try {
      for (const font of webFonts(id)) if (!font.downloaded) await deckFonts.download(font.url, deckFontsDir());
    } catch (error) {
      return { error: `Couldn't download the fonts: ${error.message}. Check the internet connection and try again.` };
    }
    return { fonts: webFonts(id) };
  });
  ipcMain.handle("looks:list", listLooks);
  ipcMain.handle("projects:list", projects);
  ipcMain.handle("projects:save", (_event, name) => {
    const title = String(name).trim();
    if (!/[a-z0-9]\.json$/.test(projectFile(title))) return { error: "Give the project a name with a letter or number in it." };
    if (fs.existsSync(projectFile(title))) return { error: `There's already a project called ${title}. Pick another name.` };
    show.project = title;
    setShow(show);
    saveNow(); // the list is read from the files
    return projects();
  });
  // Opening clears what's on air and stops waiting cues
  ipcMain.handle("projects:open", (_event, name) => {
    let saved;
    try {
      saved = withDefaults(JSON.parse(fs.readFileSync(projectFile(name), "utf8")));
    } catch {
      return { error: `Couldn't open ${name}: its file is missing or damaged.` };
    }
    try {
      if (saveTimer) saveNow(); // the show being left, with its last edits
    } catch (error) {
      return { error: `Couldn't save this show first, so ${name} wasn't opened: ${error.message}` };
    }
    cancelAll();
    history.clear(); // its steps belong to the show just left
    setShow(openProject(show, saved));
    checkMedia();
    checkTables();
    return projects();
  });
  ipcMain.handle("projects:delete", (_event, name) => {
    fs.rmSync(projectFile(name), { force: true });
    if (show.project === name) delete show.project, setShow(show); // the open show stays, as an unsaved one
    return projects();
  });
  // The Claude window: one, kept until closed; its chat lives here, so closing and reopening it keeps the conversation
  let claudeWindow = null;
  ipcMain.handle("claude:open", () => {
    if (claudeWindow) return claudeWindow.focus();
    claudeWindow = new BrowserWindow({
      width: 1240, height: 800, minWidth: 900, minHeight: 600, title: "Claude", backgroundColor: "#0e1013", titleBarStyle: "hiddenInset",
      webPreferences: { preload: path.join(__dirname, "preload.js") },
    });
    claudeWindow.loadFile(path.join(__dirname, "claude.html"));
    claudeWindow.on("closed", () => (claudeWindow = null));
  });
  ipcMain.handle("claude:send", (_event, turn) => chatTurn(turn));
  ipcMain.handle("claude:new", () => ((chat = NEW_CHAT()), (draft = ""), true));
  ipcMain.handle("claude:state", () => ({ kind: chat.kind, drafts: chat.drafts, pick: chat.pick, log: chat.log, fields: chat.kind === "look" ? fieldsOf(draft) : [], programUrl: server.programUrl }));
  // The trim window: one per video, kept until closed
  const trimming = new Map(); // graphic id → its trim window
  ipcMain.handle("trim:open", (_event, id) => {
    if (!graphic(id)?.video) return;
    if (trimming.has(id)) return trimming.get(id).focus();
    const trim = new BrowserWindow({
      width: 1100, height: 760, minWidth: 760, minHeight: 540, title: "Trim", backgroundColor: "#0e1013", titleBarStyle: "hiddenInset",
      webPreferences: { preload: path.join(__dirname, "preload.js") },
    });
    trim.loadFile(path.join(__dirname, "trim.html"), { query: { id } });
    trimming.set(id, trim);
    trim.on("closed", () => trimming.delete(id));
  });
  // In and out points in seconds (null for the start or end), and the frame rate the window measured
  ipcMain.handle("trim:save", (_event, { id, inPoint, outPoint, fps }) => {
    const item = graphic(id);
    const seconds = (value) => (Number.isFinite(value) && value >= 0 ? value : undefined);
    if (!item?.video) return;
    if (seconds(outPoint) !== undefined && seconds(outPoint) <= (seconds(inPoint) ?? 0)) return;
    edited(() => Object.assign(item, { inPoint: seconds(inPoint), outPoint: seconds(outPoint), fps: seconds(fps) || item.fps }));
  });
  // Saves the picked theme into the show (under Your themes, and as the show theme if asked), or the look to the own looks
  ipcMain.handle("claude:save", (_event, { name, pick = 0, useNow = false }) => {
    const chosen = chat.drafts[pick];
    if (!chosen) return { error: "There's no design to save yet." };
    const title = String(name ?? "").trim().slice(0, 40);
    if (chat.kind === "theme") {
      const id = `t${Date.now().toString(36)}${crypto.randomBytes(2).toString("hex")}`;
      const theme = { ...JSON.parse(JSON.stringify(chosen)), id, name: title || chosen.name, note: chosen.note || `Your own, made with Claude` };
      edited(() => {
        show.themes = [...(show.themes ?? []), theme];
        if (useNow) show.theme = { theme: id, palette: 0 };
      });
      return { saved: theme.name, kind: "theme" };
    }
    if (chat.kind === "stinger") {
      const custom = JSON.parse(JSON.stringify(chosen));
      const stinger = { ...custom, id: `s${Date.now().toString(36)}${crypto.randomBytes(2).toString("hex")}`, name: title || chosen.name, look: STINGER_CUSTOM, variation: 0, colours: 0 };
      Object.assign(stinger, STINGER_ENGINE.DryFlyStinger.timing(stinger), { title: stinger.name }); // main times the cut from these
      edited(() => (show.stingers = [...show.stingers, stinger]));
      return { saved: title || chosen.name, kind: "stinger" };
    }
    const file = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    if (!file) return { error: "Give the look a name." };
    if (lookFile(`${file}.html`)) return { error: `There's already a look called ${file}. Pick another name.` };
    fs.mkdirSync(ownLooks(), { recursive: true });
    fs.writeFileSync(path.join(ownLooks(), `${file}.html`), chosen);
    for (const window of BrowserWindow.getAllWindows()) window.webContents.send("looks", listLooks());
    return { saved: file, kind: "look" };
  });

  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    title: "Dryfly",
    backgroundColor: "#0e1013",
    titleBarStyle: "hiddenInset",
    // It plays the videos' sound on cue, so its timers mustn't slow down when it's behind other windows
    webPreferences: { preload: path.join(__dirname, "preload.js"), backgroundThrottling: false },
  });
  window.loadFile(path.join(__dirname, "control.html"));
  // A crashed or hung control window is drawn again; what's on air lives here in the main process, so nothing changes on air
  const redraw = (why) => (log(`Control window ${why}; drawing it again`), window.webContents.reload());
  window.webContents.on("render-process-gone", (_event, details) => details.reason !== "clean-exit" && redraw(`stopped (${details.reason})`));
  window.webContents.on("unresponsive", () => (log("Control window stopped responding"), window.webContents.forcefullyCrashRenderer()));
  // Quitting with something on air takes it off the program, so ask first
  let sure = false;
  window.on("close", (event) => {
    const live = show.cart.filter((item) => item.live).length;
    if (sure || !live) return;
    const answer = dialog.showMessageBoxSync(window, {
      type: "warning", buttons: ["Quit", "Cancel"], defaultId: 1, cancelId: 1,
      message: `Quit Dryfly with ${live} graphic${live === 1 ? "" : "s"} on air?`,
      detail: "Everything Dryfly has on the program goes off at once.",
    });
    if (answer === 0) sure = true;
    else event.preventDefault();
  });
  // Closing the control window quits, even with the UltraStudio's hidden program window still open
  window.on("closed", () => app.quit());
});

app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => {
  try {
    if (saveTimer) saveNow();
  } catch (error) {
    log("Couldn't save the show:", error);
  }
});
