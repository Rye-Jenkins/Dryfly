// Draws the show on the program stage and keeps it in step with the control window, over /events.
// Graphics come two ways: Overlay50's engine draws its types on one canvas; files in looks/ are HTML.

const W = 1920;
const H = 1080;
const IN = 0.7; // Overlay50's own in and out times, in seconds
const OUT = 0.6;

const stage = document.getElementById("stage");
const slides = document.getElementById("slides");
const frame = slides.querySelector("iframe");
const graphics = document.getElementById("graphics");
const engine = document.getElementById("engine").getContext("2d");
const looks = new Map(); // look name → its markup, fetched once
const htmlOnAir = new Map(); // cart item id → its element
const drawn = new Map(); // cart item id → { cfg, start, end } for engine graphics on air or going off
const fontsAsked = new Set();

function fit() {
  stage.style.transform = `scale(${Math.min(innerWidth / W, innerHeight / H)})`;
}
addEventListener("resize", fit);
fit();

async function look(name) {
  if (!looks.has(name)) {
    const response = await fetch(`/looks/${encodeURIComponent(name)}.html`);
    if (!response.ok) return ""; // not kept, so it's asked for again once the file is back
    looks.set(name, await response.text());
  }
  return looks.get(name);
}

// Waits (briefly) for a theme's fonts, which are bundled in fonts/ and listed in fonts.css
function loadFonts(theme) {
  const specs = LTE.fontSpecs(theme); // by font, not theme id: the show's own themes can change font
  if (fontsAsked.has(specs.join())) return Promise.resolve();
  fontsAsked.add(specs.join());
  return new Promise((done) => {
    Promise.all(specs.map((f) => document.fonts.load(f).catch(() => {}))).then(done, done);
    setTimeout(done, 1500); // never hold a take for fonts
  });
}

const FULL = { x: 0, y: 0, width: W, hidden: false };
/** The slides in a zone as a keyframe, grown by "grow" around the zone's middle (1 is the zone's own size). */
function keyframe(zone, grow = 1, opacity = zone.hidden ? 0 : 1) {
  const width = zone.width * grow;
  const x = zone.x + (zone.width - width) / 2;
  const y = zone.y + ((zone.width - width) * H) / W / 2;
  return { transform: `translate(${x}px, ${y}px) scale(${width / W})`, opacity };
}

let placed = null; // the zone the slides are in or on their way to, as JSON
/**
 * Moves the slides to their zone with that zone's animation: slide glides there, scale shrinks away and grows in
 * the new zone, fade fades out and in again there, cut jumps. Companion can choose another animation for one move. A zone edited while the slides are in it moves them too.
 */
function placeSlides({ slides: { url, position, animation: chosen }, zones = [], animations = [] }) {
  if (frame.getAttribute("src") !== url) frame.src = url;
  const zone = zones.find((entry) => entry.id === position) ?? zones[0] ?? FULL;
  if (JSON.stringify(zone) === placed) return;
  const from = placed ? JSON.parse(placed) : null;
  placed = JSON.stringify(zone);
  moveToZone(slides, zone, from, animations.find((entry) => entry.id === (chosen ?? zone.animation)) ?? animations[0]);
}

/** Moves a full-program element (the slides, or a presentation) to a zone, from the zone it was in, with that animation. */
function moveToZone(element, zone, from, animation) {
  const now = getComputedStyle(element);
  const start = { transform: now.transform, opacity: now.opacity }; // where it is, even mid-move
  for (const running of element.getAnimations()) running.cancel();
  const end = keyframe(zone);
  Object.assign(element.style, end);
  if (!from || !animation || animation.style === "cut" || !(animation.duration > 0)) return;
  const easing = animation.easing || "ease";
  const frames = {
    slide: [{ ...start, easing }, end],
    scale: [{ ...start, easing }, { ...keyframe(from, 0.01), offset: 0.5 }, { ...keyframe(zone, 0.01), offset: 0.5, easing }, end],
    fade: [{ ...start, easing }, { ...keyframe(from, 1, 0), offset: 0.5 }, { ...keyframe(zone, 1, 0), offset: 0.5, easing }, end],
  }[animation.style];
  if (frames) element.animate(frames, { duration: animation.duration * 1000 });
}

/**
 * A look in its own shadow root, so its CSS styles only itself, never the slides or the other graphics.
 * Its markup sits in one inner element, which gets the "out" class when it's cleared.
 */
function lookElement(markup) {
  const holder = document.createElement("div");
  holder.style.cssText = "position: absolute; inset: 0";
  holder.attachShadow({ mode: "open" }).append(document.createElement("div"));
  holder.shadowRoot.firstChild.innerHTML = markup;
  return holder;
}

/**
 * Applies a graphic's Scale and its X and Y. These are the CSS translate and scale properties, apart from transform,
 * so they add to a move between zones instead of fighting it. "scaled" is what grows when it isn't the whole holder.
 */
function adjust(holder, { size, x, y }, scaled = holder) {
  holder.style.translate = `${x || 0}px ${y || 0}px`;
  scaled.style.scale = (size || 100) / 100;
}

/** Places a look: scaled from the side of the stage it sits nearest, and moved. Offsets ignore its animations. */
function adjustLook(holder, air) {
  const boxes = [...holder.shadowRoot.firstChild.children].filter((el) => el.offsetWidth);
  const x = Math.min(...boxes.map((el) => el.offsetLeft));
  const y = Math.min(...boxes.map((el) => el.offsetTop));
  const width = Math.max(...boxes.map((el) => el.offsetLeft + el.offsetWidth)) - x;
  const height = Math.max(...boxes.map((el) => el.offsetTop + el.offsetHeight)) - y;
  const at = boxes.length ? DryFlyPlace.pin({ x, y, width, height }) : { x: W / 2, y: H / 2 };
  holder.style.transformOrigin = `${at.x}px ${at.y}px`;
  adjust(holder, air);
}

/** Plays an HTML look's way out (its .out animation), then removes it. */
function takeOut(element) {
  const inner = element.shadowRoot.firstChild;
  inner.classList.add("out");
  const remove = () => element.remove();
  // Once every part is out, not just the first; a loop never ends, so it isn't waited for
  const parts = inner.getAnimations({ subtree: true }).filter((running) => running.effect.getComputedTiming().endTime !== Infinity);
  Promise.allSettled(parts.map((running) => running.finished)).then(remove);
  setTimeout(remove, 2000);
}

/** An imported image as a look: at its place and own size, fading in and out. */
function imageMarkup(item, positions) {
  const { x, y, width, height } = DryFlyPlace.imageBox(item.air.fields.align, item.width, item.height, positions);
  return `<style>img { position: absolute; left: ${x}px; top: ${y}px; width: ${width}px; height: ${height}px; animation: in 0.5s both }
    .out img { animation: out 0.5s both } @keyframes in { from { opacity: 0 } } @keyframes out { to { opacity: 0 } }</style>
    <img src="${DryFlyShow.mediaPath(item)}" alt="">`;
}

/** Looks and images: HTML in their own shadow roots. An image moves at once when its custom position is edited. */
async function drawHtml(item, positions) {
  const shown = htmlOnAir.get(item.id);
  if (!item.live) {
    if (shown) htmlOnAir.delete(item.id), takeOut(shown);
    return;
  }
  const markup = item.image ? imageMarkup(item, positions) : DryFlyTemplate.fill(await look(item.look), item.air.fields);
  const key = JSON.stringify([markup, item.air.size, item.air.x, item.air.y]);
  if (!shown) {
    const holder = lookElement(markup);
    holder.dataset.key = key;
    graphics.append(holder);
    adjustLook(holder, item.air);
    htmlOnAir.set(item.id, holder);
  } else if (shown.dataset.key !== key) {
    // Updated on air: swap the text in place and skip to the end of the way in, keeping the .out rules for Clear.
    // Looping animations have no end, so they carry on.
    shown.dataset.key = key;
    const inner = shown.shadowRoot.firstChild;
    inner.innerHTML = markup;
    for (const running of inner.getAnimations({ subtree: true })) if (running.effect.getComputedTiming().endTime !== Infinity) running.finish();
    adjustLook(shown, item.air);
  }
}

// Lottie looks (src/lottie.js): an SVG animation each, played to the end of its "in" marker and held there; on Clear
// its "out" marker plays (or its way in, backwards) and it goes. Update rebuilds it with the new text, held.
const lottieFiles = new Map(); // look name → its animation data, fetched once
const lottiesOnAir = new Map(); // cart item id → { holder, anim, key }
async function lottieData(name) {
  if (!lottieFiles.has(name)) {
    const data = await fetch(`/looks/${encodeURIComponent(name)}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    // lottie-web measures each letter as it builds the animation, so its fonts must be there first (never held long)
    const WEIGHTS = { bold: 700, black: 900, medium: 500, light: 200, thin: 200 }; // the style names lottie-web knows
    const specs = (data?.fonts?.list ?? []).map((f) => `${String(f.fStyle).toLowerCase().includes("italic") ? "italic " : ""}${String(f.fStyle).toLowerCase().split(" ").map((s) => WEIGHTS[s]).find(Boolean) ?? 400} 40px "${f.fFamily}"`);
    await Promise.race([Promise.all(specs.map((spec) => document.fonts.load(spec).catch(() => {}))), new Promise((done) => setTimeout(done, 1500))]);
    lottieFiles.set(name, data);
  }
  return lottieFiles.get(name);
}
/** Scales a Lottie look as other looks are, from its box once it's in: read by drawing that frame for a moment. */
function pinLottie(holder, anim, frame) {
  const { renderer } = anim;
  const now = renderer.renderedFrame;
  renderer.renderFrame(frame);
  const stageBox = stage.getBoundingClientRect();
  const k = stageBox.width / W;
  const box = holder.querySelector("svg > g").getBoundingClientRect();
  const { x, y } = DryFlyPlace.pin({ x: (box.x - stageBox.x) / k, y: (box.y - stageBox.y) / k, width: box.width / k, height: box.height / k });
  holder.style.transformOrigin = `${x}px ${y}px`;
  renderer.renderFrame(now);
}
function lottieIn(data, air, held) {
  const holder = document.createElement("div");
  holder.style.cssText = `position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px`;
  graphics.append(holder);
  const anim = lottie.loadAnimation({ container: holder, renderer: "svg", loop: false, autoplay: false, animationData: DryFlyLottie.fill(data, air.fields) });
  const way = DryFlyLottie.segments(data).in;
  if (held) anim.goToAndStop(way[1] - 1, true);
  else anim.playSegments(way, true);
  // Its box can only be read once it's built, a moment from now; until then it's out of sight
  holder.style.visibility = "hidden";
  anim.addEventListener("DOMLoaded", () => {
    adjust(holder, {}); // measured at its own size and place
    pinLottie(holder, anim, way[1] - 1);
    adjust(holder, air);
    holder.style.visibility = "";
  });
  return { holder, anim, data };
}
function lottieOut({ holder, anim, data }) {
  const { in: way, out } = DryFlyLottie.segments(data);
  const gone = () => (anim.destroy(), holder.remove());
  anim.addEventListener("complete", gone);
  setTimeout(gone, 3000); // never leave one on air
  anim.playSegments(out ?? [way[1], way[0]], true); // backwards when it has no "out" marker
}
async function drawLottie(item) {
  const shown = lottiesOnAir.get(item.id);
  if (!item.live) return shown && (lottiesOnAir.delete(item.id), lottieOut(shown));
  const key = JSON.stringify([item.air.fields, item.air.size, item.air.x, item.air.y]);
  if (shown?.key === key) return;
  const data = await lottieData(item.look);
  if (!data) return; // its file is gone
  if (shown) shown.anim.destroy(), shown.holder.remove();
  lottiesOnAir.set(item.id, { ...lottieIn(data, item.air, Boolean(shown)), key });
}

// Videos: a muted <video> (their sound plays out of the Mac from the control window), shown from run.startAt to
// run.outAt, holding its first frame holdStart seconds and its last frame until it goes. The way in and out are the slides' animations; a stinger covering either makes it a cut.
const videosOnAir = new Map(); // cart item id → { holder, video, startAt, outAt, timers }
function dropVideo(id, entry) {
  entry.timers.forEach(clearTimeout);
  entry.holder.remove();
  if (videosOnAir.get(id) === entry) videosOnAir.delete(id);
}
const at = (entry, ms, run) => entry.timers.push(setTimeout(run, ms - Date.now()));

/** Plays a way in (or out, reversed) on a video at its box: slide comes from the side it's nearest, scale grows from its middle, fade fades. */
function motion(element, { box, air }, animation, out) {
  if (!animation || !(animation.duration > 0)) return null;
  const frames = {
    slide: [{ transform: `translateX(${DryFlyPlace.slideFrom(box, air)}px)` }, { transform: "none" }],
    scale: [{ transform: "scale(0.01)" }, { transform: "none" }],
    fade: [{ opacity: 0 }, { opacity: 1 }],
  }[animation.style];
  if (!frames) return null;
  return element.animate(out ? frames.reverse() : frames, { duration: animation.duration * 1000, easing: animation.easing || "ease", fill: "both" });
}

function drawVideo(item, show) {
  const run = item.run;
  let entry = videosOnAir.get(item.id);
  if (entry && entry.startAt !== run?.startAt) dropVideo(item.id, entry), (entry = null); // taken again, or gone
  if (!run || (run.outAt !== null && run.outAt < Date.now() - 1000)) return;
  const animation = (id) => show.animations?.find((entry) => entry.id === id) ?? { style: "fade", duration: 0.5 };
  const air = item.air ?? { fields: item.fields };
  const box = DryFlyPlace.imageBox(air.fields.align, item.width, item.height, show.positions);
  if (!entry) {
    const holder = document.createElement("div");
    holder.style.cssText = "position: absolute; inset: 0";
    const video = Object.assign(document.createElement("video"), { muted: true, playsInline: true, preload: "auto", src: DryFlyShow.mediaPath(item) });
    video.style.cssText = "position: absolute; visibility: hidden";
    holder.append(video);
    graphics.append(holder);
    entry = { holder, video, startAt: run.startAt, outAt: null, timers: [] };
    videosOnAir.set(item.id, entry);
    const mine = entry;
    // Started by the clock; Locked sync (watchPicture) also keeps it there as it plays
    // It appears on its first frame (its in point), held holdStart seconds, then plays to its out point, and that
    // last frame stays until it goes
    const inPoint = item.inPoint || 0;
    const playFrom = DryFlyShow.playFrom(item); // in the past when it was loaded to a time
    const playTo = playFrom + DryFlyShow.playLength(item) * 1000;
    video.currentTime = inPoint;
    at(entry, run.startAt, () => {
      video.style.visibility = "";
      if (!run.inStinger) motion(video, mine, animation(item.wayIn), false);
    });
    at(entry, playFrom, () => {
      // Locked sync seeks only if it's late, since a seek holds the picture back while it decodes
      const late = (Date.now() - playFrom) / 1000;
      if (!item.lockSync || late > 1 / (item.fps || 30)) video.currentTime = inPoint + Math.max(0, late);
      video.play().catch(() => {});
    });
    watchPicture(mine, item, playFrom, playTo);
    at(entry, playTo, () => {
      video.pause();
      video.currentTime = inPoint + DryFlyShow.playLength(item) - 0.5 / (item.fps || 30); // the middle of its last frame
    });
  }
  // Where and how big, from what's on air, so Update moves it
  Object.assign(entry, { box, air });
  Object.assign(entry.video.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` });
  const pin = DryFlyPlace.pin(box);
  entry.holder.style.transformOrigin = `${pin.x}px ${pin.y}px`;
  adjust(entry.holder, air);
  if (run.outAt !== null && entry.outAt !== run.outAt) {
    entry.outAt = run.outAt;
    const mine = entry;
    const way = run.outStinger ? null : animation(item.wayOut);
    at(entry, run.outAt, () => way && motion(mine.video, mine, way, true));
    // by the clock, not the animation's end, which never comes while the page isn't drawing
    at(entry, run.outAt + (way?.duration || 0) * 1000, () => dropVideo(item.id, mine));
  }
}

// Picture timing: each frame shown is checked against where the clock says the video should be then (ms, + ahead),
// and reported to the app twice a second for the editor's sync readout. With Locked sync on it's also kept there,
// by a seek: once early on if its start landed over a frame out, then only if it's more than three frames out over
// a whole second (a stall), at most every 5 s, since each seek is a small hitch. Averaged, because frames land up to a frame
// either side of the clock as the page's refresh and the video's frame rate slip past each other: that isn't drift.
// Not by changing its speed: in Chromium each speed change stalls the picture a frame or two.
const PAGE = Math.random().toString(36).slice(2); // several program pages can be open: the UltraStudio's, OBS's
let seekLead = 0.05; // s a seek aims ahead, for the time it takes; learnt from how the last one landed
function watchPicture(entry, item, playFrom, playTo) {
  const { video } = entry;
  const inPoint = item.inPoint || 0;
  const frame = 1 / (item.fps || 30);
  let [errors, sentAt, recent, seekedAt, seeks] = [[], 0, [], 0, 0];
  const check = (_now, meta) => {
    if (videosOnAir.get(item.id) !== entry) return;
    const shownAt = performance.timeOrigin + meta.expectedDisplayTime;
    if (shownAt >= playTo) return; // stopped on its last frame
    if (shownAt >= playFrom) {
      const error = meta.mediaTime - inPoint - (shownAt - playFrom) / 1000; // seconds
      errors.push(error * 1000);
      const early = shownAt - playFrom < 3000;
      if (item.lockSync && recent.push(error) >= (early ? 0.5 : 1) / frame) {
        const off = recent.reduce((a, b) => a + b) / recent.length;
        recent = [];
        const allowed = early ? seeks === 0 && Math.abs(off) > frame : shownAt - seekedAt > 5000 && Math.abs(off) > 3 * frame;
        if (allowed && playTo - shownAt > 1000) {
          if (shownAt - seekedAt < 6000) seekLead = Math.max(0, Math.min(0.3, seekLead - off)); // the last seek landed off by this
          [seekedAt, seeks] = [shownAt, seeks + 1];
          video.currentTime = inPoint + (Date.now() - playFrom) / 1000 + seekLead;
        }
      }
      if (shownAt - sentAt > 500 && errors.length) {
        const picture = errors.reduce((a, b) => a + b) / errors.length;
        if (!NEXT) fetch("/sync", { method: "POST", body: JSON.stringify({ page: PAGE, id: item.id, startAt: entry.startAt, picture }) }).catch(() => {});
        [errors, sentAt] = [[], shownAt];
      }
    }
    video.requestVideoFrameCallback(check);
  };
  video.requestVideoFrameCallback?.(check);
}

// Presentations: a built Presenter.js deck in a sandboxed frame (scripts, but no access to this page or Dryfly's
// address), full screen over the program. It's told to step with postMessage (dmx-deck/src/dryfly.ts): Next step plays
// the build's animation, any other move jumps to the finished stop. Once loaded it's sent to the show's stop, so a
// reload comes back to where it was.
const decksOnAir = new Map(); // cart item id → { holder, frame, src, at, ready }
function dropDeck(id, entry) {
  if (decksOnAir.get(id) === entry) decksOnAir.delete(id);
  entry.holder.animate([{ opacity: getComputedStyle(entry.holder).opacity }, { opacity: 0 }], { duration: 500, fill: "forwards" });
  setTimeout(() => entry.holder.remove(), 500); // by the clock: a hidden page draws no animation frames
}
function tellDeck(entry, message) {
  entry.frame.contentWindow?.postMessage(message, "*"); // its origin is opaque, so "*"; nothing secret is sent
}
function gotoStop(entry, item) {
  const stop = DryFlyShow.stopAt(item);
  if (stop) tellDeck(entry, { type: "goto", slide: stop[0], build: stop[1] });
}
function drawPresentation(item, { zones = [], animations = [] }) {
  let entry = decksOnAir.get(item.id);
  // Downloading its fonts changes the address, so the deck loads again with them
  const src = `/deck/${encodeURIComponent(item.deckKey)}/index.html?output${item.fontsMissing?.length ? "&fonts=missing" : ""}`;
  if (entry && (!item.live || entry.src !== src)) dropDeck(item.id, entry), (entry = null); // cleared, or relinked
  if (!item.live) return;
  if (!entry) {
    const holder = document.createElement("div");
    holder.style.cssText = `position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; transform-origin: 0 0`;
    const frame = Object.assign(document.createElement("iframe"), { src, title: item.fields.name ?? "Presentation" });
    frame.sandbox = "allow-scripts";
    frame.allowTransparency = true;
    frame.style.cssText = "width: 100%; height: 100%; border: 0; background: transparent";
    holder.append(frame);
    graphics.append(holder);
    decksOnAir.set(item.id, (entry = { holder, frame, src, at: item.at ?? 0, ready: false, item, placed: null }));
  }
  // In its zone (Full until one is picked), moving with the zone's animation when it's changed on air
  const zone = zones.find((z) => z.id === (item.zone ?? "full")) ?? FULL;
  if (JSON.stringify(zone) !== entry.placed) {
    const from = entry.placed && JSON.parse(entry.placed);
    entry.placed = JSON.stringify(zone);
    moveToZone(entry.holder, zone, from, animations.find((a) => a.id === zone.animation) ?? animations[0]);
    if (!from && !zone.hidden) entry.holder.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 }); // just taken: fades in
  }
  adjust(entry.holder, item.air, entry.frame); // the deck grows about its zone's middle
  entry.item = item;
  if (!entry.ready || entry.at === (item.at ?? 0)) return;
  const forward = (item.at ?? 0) === entry.at + 1;
  entry.at = item.at ?? 0;
  if (forward) tellDeck(entry, { type: "next" });
  else gotoStop(entry, item);
}
// The deck says where it is when it's ready and after each step; the first time, it's sent to the show's stop
addEventListener("message", (event) => {
  for (const entry of decksOnAir.values()) {
    if (event.source !== entry.frame.contentWindow || event.data?.type !== "where" || entry.ready) continue;
    entry.ready = true;
    entry.at = entry.item.at ?? 0;
    gotoStop(entry, entry.item);
  }
});

// OGraf graphics (src/ograf.js): someone else's web component, in a sandboxed frame like a presentation's, full screen.
// Its own page (src/ograf.html) loads it; it's told to play, update and stop, and says when its way out has finished.
const ografOnAir = new Map(); // cart item id → { holder, frame, src, item, data, at, ready }
const tellOgraf = (entry, ograf, params) => entry.frame.contentWindow?.postMessage({ ograf, ...params }, "*");
function ografOut(id, entry) {
  if (ografOnAir.get(id) === entry) ografOnAir.delete(id);
  const gone = () => (entry.holder.remove(), removeEventListener("message", entry.heard));
  if (!entry.ready) return gone();
  entry.gone = gone; // once it says it has stopped
  tellOgraf(entry, "stop", {});
  setTimeout(gone, 5000); // never leave one on air
}
function drawOgraf(item) {
  let entry = ografOnAir.get(item.id);
  const src = `/deck/${encodeURIComponent(item.deckKey)}/__dryfly-ograf.html`;
  const dataOf = ({ ograf, air }) => JSON.stringify(DryFlyOgraf.dataOf(ograf, air.fields));
  if (entry && (!item.live || entry.src !== src)) ografOut(item.id, entry), (entry = null); // cleared, or relinked
  if (!item.live) return;
  if (!entry) {
    const holder = document.createElement("div");
    holder.style.cssText = "position: absolute; inset: 0";
    const frame = Object.assign(document.createElement("iframe"), { src, title: item.ograf.name });
    frame.sandbox = "allow-scripts";
    frame.allowTransparency = true;
    frame.style.cssText = "width: 100%; height: 100%; border: 0; background: transparent";
    entry = { holder, frame, src, item, ready: false };
    const mine = entry;
    entry.heard = ({ source, data: said }) => {
      if (source !== frame.contentWindow) return;
      if (said?.ograf === "failed") console.error("OGraf graphic", mine.item.ograf.name, said.message);
      if (said?.ograf === "stopped") mine.gone?.();
    };
    addEventListener("message", entry.heard);
    // Its page is there: load the graphic with what's on air by now, and play it to its step
    frame.addEventListener("load", () => {
      const { item: now } = mine;
      Object.assign(mine, { ready: true, data: dataOf(now), at: now.at ?? 0 });
      tellOgraf(mine, "load", { main: now.ograf.main, data: JSON.parse(mine.data) });
      // on air a while already, so this page was opened again: straight to how it looks now
      tellOgraf(mine, "play", { ...(mine.at ? { goto: mine.at } : { delta: 1 }), skipAnimation: Date.now() - now.takenAt > 3000 });
    });
    holder.append(frame);
    graphics.append(holder);
    ografOnAir.set(item.id, entry);
  }
  entry.item = item;
  adjust(entry.holder, item.air);
  if (!entry.ready) return;
  const text = dataOf(item);
  if (text !== entry.data) (entry.data = text), tellOgraf(entry, "update", { data: JSON.parse(text) });
  const at = item.at ?? 0;
  if (at !== entry.at) tellOgraf(entry, "play", at === entry.at + 1 ? { delta: 1 } : { goto: at }), (entry.at = at);
}

// 3D models (src/model.js): grow out of a zone (the slides' corner, unless the graphic picks another) into their own,
// turning, and shrink back into it when cleared. A zone or spin changed on air moves or changes it at once.
const modelsOnAir = new Map(); // cart item id → { holder, view, src, placed }
const modelReady = new Promise((ready) => (window.DryFlyModel ? ready() : addEventListener("dryfly-model", ready, { once: true })));
const glide = (animation) => ({ style: "slide", duration: animation?.duration > 0 ? animation.duration : 0.8, easing: animation?.easing || "cubic-bezier(0.2, 0.7, 0.2, 1)" });
function modelOut(id, entry, from, animation) {
  if (modelsOnAir.get(id) === entry) modelsOnAir.delete(id);
  const { duration, easing } = glide(animation);
  const now = getComputedStyle(entry.holder);
  for (const running of entry.holder.getAnimations()) running.cancel();
  entry.holder.animate([{ transform: now.transform, opacity: now.opacity, easing }, { ...keyframe(from), opacity: 1, offset: 0.75 }, { ...keyframe(from), opacity: 0 }], { duration: duration * 1000, fill: "forwards" });
  setTimeout(() => (entry.view.dispose(), entry.holder.remove()), duration * 1000 + 50); // by the clock, as decks do
}
async function drawModel(item, { zones = [], animations = [] }) {
  let entry = modelsOnAir.get(item.id);
  const src = DryFlyShow.mediaPath(item);
  const from = zones.find((z) => z.id === (item.from ?? "corner")) ?? FULL;
  const animationOf = (zone) => animations.find((a) => a.id === zone.animation) ?? animations[0];
  if (entry && (!item.live || entry.src !== src)) modelOut(item.id, entry, from, animationOf(from)), (entry = null); // cleared, or relinked
  if (!item.live) return;
  await modelReady;
  if (!item.live || modelsOnAir.has(item.id) !== Boolean(entry)) return; // a newer show arrived while waiting
  if (!entry) {
    const holder = document.createElement("div");
    holder.style.cssText = `position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; transform-origin: 0 0`;
    Object.assign(holder.style, keyframe(from, 1, 0));
    graphics.append(holder);
    const view = window.DryFlyModel.create(holder, src, { spin: item.spin ?? 20, tilt: item.tilt ?? 10, takenAt: item.takenAt });
    modelsOnAir.set(item.id, (entry = { holder, view, src, placed: null }));
  }
  entry.view.set({ spin: item.spin ?? 20, tilt: item.tilt ?? 10 });
  adjust(entry.holder, item.air, entry.holder.firstChild); // its canvas grows about its zone's middle
  const zone = zones.find((z) => z.id === (item.zone ?? "full")) ?? FULL;
  if (JSON.stringify(zone) === entry.placed) return;
  const was = entry.placed;
  entry.placed = JSON.stringify(zone);
  const first = !was;
  if (first) entry.holder.style.opacity = 1; // grows from the zone, seen from the start
  moveToZone(entry.holder, zone, first ? from : JSON.parse(was), glide(animationOf(zone)));
  if (first) entry.holder.animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1 }], { duration: glide(animationOf(zone)).duration * 1000 });
}

async function drawEngine(item, now) {
  const entry = drawn.get(item.id);
  if (item.live) {
    const cfg = { type: item.type, theme: item.air.theme, palette: item.air.palette, fields: item.air.fields, size: item.air.size, x: item.air.x, y: item.air.y };
    // A theme of the show's own is drawn from the copy taken with the graphic, under a name of the graphic's own
    if (item.air.own) LTE.THEMES[(cfg.theme = `${item.air.theme}@${item.id}`)] = item.air.own;
    cfg.theme = DryFlyShow.tunedTheme(LTE, cfg.theme, cfg.palette, item.air);
    await loadFonts(cfg.theme);
    if (!entry || entry.end) {
      drawn.set(item.id, { cfg, start: now, end: 0 });
    } else {
      entry.cfg = cfg;
    }
  } else if (entry && !entry.end) {
    entry.end = now;
  }
}

async function draw(show) {
  placeSlides(show);
  const now = performance.now() / 1000;
  for (const item of show.cart) {
    try {
      if (item.presentation) drawPresentation(item, show);
      else if (item.ograf) drawOgraf(item);
      else if (item.model) await drawModel(item, show);
      else if (item.video) drawVideo(item, show);
      else if (item.lottie) await drawLottie(item);
      else if (item.look || item.image) await drawHtml(item, show.positions);
      else await drawEngine(item, now);
    } catch (error) {
      console.error("Couldn't draw", item.id, error); // the other graphics still draw
    }
  }
  // A graphic removed from the cart while on air goes too
  const ids = new Set(show.cart.map((item) => item.id));
  for (const [id, element] of htmlOnAir) if (!ids.has(id)) htmlOnAir.delete(id), takeOut(element);
  for (const [id, entry] of videosOnAir) if (!ids.has(id)) dropVideo(id, entry);
  for (const [id, entry] of decksOnAir) if (!ids.has(id)) dropDeck(id, entry);
  for (const [id, entry] of ografOnAir) if (!ids.has(id)) ografOut(id, entry);
  for (const [id, entry] of modelsOnAir) if (!ids.has(id)) modelOut(id, entry, FULL, null);
  for (const [id, entry] of lottiesOnAir) if (!ids.has(id)) lottiesOnAir.delete(id), lottieOut(entry);
  for (const [id, entry] of drawn) if (!ids.has(id) && !entry.end) entry.end = now;
  order = show.cart.map((item) => item.id);
  positions = show.positions ?? [];
}

// The stinger playing: drawn over everything, frame by frame from the moment the app chose, so its covered frames
// land when the app cuts the switcher
const stingerCanvas = document.getElementById("stinger").getContext("2d");
let playing = null; // { startAt, s }
function playStinger(show) {
  for (const stinger of show.stingers ?? []) {
    if (stinger.videoFile) stingerVideo(stinger); // loaded ahead, like the fonts
    // load every stinger's fonts ahead, so a play never waits on them
    else for (const spec of DryFlyStinger.fontSpecs(DryFlyStinger.settings(stinger))) if (!fontsAsked.has(spec)) fontsAsked.add(spec), document.fonts.load(spec).catch(() => {});
  }
  for (const [id, { video }] of stingerVideos) if (!show.stingers?.some((stinger) => stinger.id === id)) video.remove(), stingerVideos.delete(id);
  const p = show.playing;
  if (!p || p.startAt === (playing?.startAt ?? videoPlaying) || Date.now() > p.endsAt) return;
  const stinger = show.stingers.find((entry) => entry.id === p.id);
  if (stinger?.videoFile) playVideoStinger(stingerVideo(stinger), p);
  else if (stinger) playing = { startAt: p.startAt, s: DryFlyStinger.settings(stinger) };
}

// Video stingers: a <video> each, over everything, loaded ahead and shown only while it plays. Muted: a stinger's
// sound plays out of the Mac from the control window.
const stingerVideos = new Map(); // stinger id → { src, video }
let videoPlaying = null; // the startAt of the video stinger playing
function stingerVideo(stinger) {
  const src = `/media/${encodeURIComponent(stinger.id)}?file=${encodeURIComponent(stinger.videoFile)}`; // a relinked file loads anew
  let entry = stingerVideos.get(stinger.id);
  if (entry?.src !== src) {
    entry?.video.remove();
    const video = Object.assign(document.createElement("video"), { muted: true, preload: "auto", playsInline: true, src, className: "stinger-video", hidden: true });
    stage.append(video);
    stingerVideos.set(stinger.id, (entry = { src, video }));
  }
  return entry.video;
}
function playVideoStinger(video, p) {
  videoPlaying = p.startAt;
  video.pause();
  video.currentTime = 0;
  // shortcut: play() starts a frame or two after it's called, the same each time, so the switcher's Cut offset takes it up; if cuts wander, start it from requestVideoFrameCallback instead
  setTimeout(() => ((video.hidden = false), video.play().catch(() => {})), p.startAt - Date.now());
  setTimeout(() => videoPlaying === p.startAt && ((video.hidden = true), video.pause()), p.endsAt - Date.now() + 50);
}
function drawStinger() {
  if (!playing) return;
  const frame = Math.floor(((Date.now() - playing.startAt) / 1000) * playing.s.fps);
  if (frame >= playing.s.frames) return (playing = null), stingerCanvas.clearRect(0, 0, W, H);
  if (frame >= 0) Stinger50.renderStinger(stingerCanvas, 1, frame, playing.s);
}

let order = []; // cart order, so graphics lower in the list draw on top
let positions = []; // the show's custom positions; a graphic moves at once when its position is edited
let inked = false; // the canvas has something on it
function tick() {
  requestAnimationFrame(tick); // first, so an error below can't stop the ones after
  drawStinger();
  if (!drawn.size && !inked) return; // clearing an empty canvas would still send the UltraStudio a frame
  const now = performance.now() / 1000;
  engine.clearRect(0, 0, W, H);
  inked = drawn.size > 0;
  const entries = [...drawn].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
  for (const [id, entry] of entries) {
    const p = entry.end ? 1 - (now - entry.end) / OUT : Math.min(1, (now - entry.start) / IN);
    if (entry.end && p <= 0) {
      drawn.delete(id);
      continue;
    }
    const { cfg, dx, dy, x, y } = DryFlyPlace.place(entry.cfg, positions, LTE.THEMES[entry.cfg.theme]?.gap || 0);
    const size = (cfg.size || 100) / 100;
    engine.save();
    engine.translate(x + (cfg.x || 0), y + (cfg.y || 0)); // grow from the anchor, then move the graphic there
    engine.scale(size, size);
    engine.translate(dx - x, dy - y);
    try {
      LTE.render(engine, cfg, { p, time: now - entry.start, now: new Date() });
    } catch (error) {
      drawn.delete(id); // one that can't be drawn goes, rather than failing every frame
      engine.reset(); // it may have stopped with the canvas moved or clipped
      console.error("Couldn't draw", id, error);
    }
    engine.restore();
  }
}
requestAnimationFrame(tick);

// /program?next draws what the next GO will put up, for the control window's Next monitor: the cue on standby fired on
// a copy of the show, never on air. It plays no stingers, and a video the cue takes isn't shown (it has no run yet).
const NEXT = new URLSearchParams(location.search).has("next");
function nextOf(show) {
  // a loaded graphic goes before the next cue
  const cue = show.loaded ? { actions: [{ item: show.loaded, do: "take" }] } : show.cues?.[show.standby];
  if (!cue) return show;
  DryFlyShow.fireCue(show, cue, 0); // taken at 0, so a model's turn doesn't start over with each update
  for (const item of show.cart) if (!item.live) item.run = null;
  return show;
}

// One update at a time, so a slow font load can't let two updates add the same graphic twice
let drawing = Promise.resolve();
new EventSource("/events").onmessage = (event) => {
  const show = NEXT ? nextOf(JSON.parse(event.data)) : JSON.parse(event.data);
  if (!NEXT) playStinger(show); // straight away, not behind a graphic's font load
  drawing = drawing.then(() => draw(show)).catch((error) => console.error(error)); // the next update still draws
};
