// The trim window: one video, its in and out points picked on a timeline with its sound's waveform.
// Everything is counted in frames, at the video's measured frame rate; the app stores seconds.

const $ = (selector) => document.querySelector(selector);
const id = new URLSearchParams(location.search).get("id");
const video = $("#video");
const canvas = $("#timeline");
const ctx = canvas.getContext("2d");
const RATES = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60];
const RULER = 22; // px of time labels above the waveform

let fps = 30;
let last = 0; // the last frame's number
let inF = 0;
let outF = 0; // the out point's frame, shown and kept (the cut is after it)
let wave = null; // { peaks: Float32Array of the loudest sample in each bucket, perSecond: buckets a second }
let view = { start: 0, span: 1 }; // the part of the video the timeline shows, in seconds
let stopAt = null; // frame Play trim stops at
let ready = false; // keys wait until the video is loaded and its frame rate measured

const frameAt = (t) => Math.min(last, Math.max(0, Math.floor(t * fps + 1e-6)));
const now = () => frameAt(video.currentTime);
// A quarter into the frame, so the seek can't land on the frame before
const seek = (frame) => (video.currentTime = (Math.min(last, Math.max(0, frame)) + 0.25) / fps);
function timecode(frame) {
  const base = Math.round(fps);
  const s = Math.floor(frame / base);
  const pad = (n) => String(n).padStart(2, "0");
  return `${s >= 3600 ? `${pad(Math.floor(s / 3600))}:` : ""}${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}:${pad(frame % base)}`;
}

/** The frame rate, measured from a few frames played silently and snapped to the usual rates. */
async function measureFps() {
  const times = [];
  video.muted = true;
  await new Promise((done) => {
    const step = (_now, frame) => (times.push(frame.mediaTime), times.length < 15 ? video.requestVideoFrameCallback(step) : done());
    video.requestVideoFrameCallback(step);
    video.play().catch(done);
    setTimeout(done, 2000);
  });
  video.pause();
  video.muted = false;
  const gap = Math.min(...times.slice(1).map((t, i) => t - times[i]).filter((g) => g > 0.001));
  return Number.isFinite(gap) ? RATES.reduce((best, r) => (Math.abs(1 / r - gap) < Math.abs(1 / best - gap) ? r : best)) : 30;
}

/** The sound's waveform: the loudest sample in each run of 64, across the channels. */
async function loadWave(url) {
  // shortcut: decodes the whole file in memory; fine for show clips, slow for hour-long files
  const audio = await new AudioContext().decodeAudioData(await (await fetch(url)).arrayBuffer());
  const peaks = new Float32Array(Math.ceil(audio.length / 64));
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const data = audio.getChannelData(c);
    for (let i = 0; i < data.length; i++) {
      const v = Math.abs(data[i]);
      if (v > peaks[i >> 6]) peaks[i >> 6] = v;
    }
  }
  // scaled to the loudest moment, so a quiet clip still shows its shape
  return { peaks, perSecond: audio.sampleRate / 64, loudest: peaks.reduce((a, b) => Math.max(a, b), 0) || 1 };
}

// ---------- the timeline ----------

const duration = () => (last + 1) / fps;
const xOf = (t) => ((t - view.start) / view.span) * canvas.clientWidth;
const timeOf = (x) => view.start + (x / canvas.clientWidth) * view.span;
const maxZoom = () => Math.max(1, (last + 1) / 24); // all the way in: about 24 frames across

/** Shows "span" seconds, keeping time "at" still on screen (where the mouse or playhead is). */
function zoomTo(span, at = video.currentTime) {
  span = Math.min(duration(), Math.max(duration() / maxZoom(), span));
  const k = (at - view.start) / view.span;
  view = { span, start: at - k * span };
  pan(0);
  $("#zoom").value = String(Math.log(duration() / span) / Math.log(maxZoom()) || 0);
}
function pan(seconds) {
  view.start = Math.min(duration() - view.span, Math.max(0, view.start + seconds));
  draw();
}
/** Moves the view along when the playhead leaves it. */
function follow() {
  const t = video.currentTime;
  if (t < view.start || t > view.start + view.span) view.start = t - view.span * 0.2;
  pan(0);
}

function draw() {
  const ratio = devicePixelRatio || 1;
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  if (canvas.width !== w * ratio) (canvas.width = w * ratio), (canvas.height = h * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const style = getComputedStyle(document.body);
  const colour = (name) => style.getPropertyValue(name).trim();

  // Ruler: a tick a second, or a frame when zoomed in far enough
  const pxPerFrame = w / (view.span * fps);
  const step = pxPerFrame > 8 ? 1 / fps : [1, 2, 5, 10, 30, 60, 300].find((s) => (s * w) / view.span > 70) ?? 600;
  ctx.fillStyle = colour("--muted");
  ctx.font = "11px -apple-system, sans-serif";
  for (let t = Math.ceil(view.start / step) * step; t <= view.start + view.span; t += step) {
    const x = Math.round(xOf(t)) + 0.5;
    ctx.fillRect(x, RULER - 6, 1, 6);
    if (step >= 1 / fps + 1e-9 || frameAt(t) % Math.max(1, Math.round(fps / 5)) === 0) ctx.fillText(timecode(frameAt(t)), x + 3, 12);
  }

  // Waveform, mirrored about the middle
  const mid = RULER + (h - RULER) / 2;
  const tall = (h - RULER) / 2 - 6;
  ctx.fillStyle = colour("--current");
  if (wave) {
    for (let x = 0; x < w; x++) {
      const from = Math.floor(timeOf(x) * wave.perSecond);
      const to = Math.max(from + 1, Math.floor(timeOf(x + 1) * wave.perSecond));
      let peak = 0;
      for (let i = from; i < to && i < wave.peaks.length; i++) if (wave.peaks[i] > peak) peak = wave.peaks[i];
      const half = Math.max(0.5, (peak / wave.loudest) * tall);
      ctx.fillRect(x, mid - half, 1, half * 2);
    }
  } else {
    ctx.fillText(wave === false ? "No sound in this video" : "Reading the sound…", 12, mid + 4);
  }

  // Outside the trim is dimmed; the in and out markers have a tab to grab
  const inX = xOf(inF / fps);
  const outX = xOf((outF + 1) / fps);
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.fillRect(0, RULER, Math.max(0, inX), h - RULER);
  ctx.fillRect(outX, RULER, Math.max(0, w - outX), h - RULER);
  ctx.fillStyle = "#f0b429";
  for (const [x, tab] of [[inX, 1], [outX, -1]]) {
    ctx.fillRect(Math.round(x) - 1, RULER, 2, h - RULER);
    ctx.fillRect(tab > 0 ? x : x - 10, RULER, 10, 14);
  }

  // Playhead
  const px = Math.round(xOf(video.currentTime));
  ctx.fillStyle = colour("--text");
  ctx.fillRect(px - 1, 0, 2, h);

  $("#at").textContent = timecode(now());
  $("#in-at").textContent = timecode(inF);
  $("#out-at").textContent = timecode(outF);
  $("#length").textContent = `${((outF + 1 - inF) / fps).toFixed(2)} s`;
  $("#zoom-note").textContent = `${view.span.toFixed(view.span < 10 ? 2 : 0)} s across`;
  $("#play").textContent = video.paused ? "Play" : "Pause";
}

// While playing, the playhead moves; Play trim stops on the out point
function playing() {
  if (stopAt !== null && now() >= stopAt) video.pause(), seek(stopAt), (stopAt = null);
  follow();
  if (!video.paused) requestAnimationFrame(playing);
}
video.addEventListener("play", () => requestAnimationFrame(playing));
video.addEventListener("pause", draw);
video.addEventListener("seeked", draw);

function setIn(frame) {
  inF = Math.max(0, Math.min(frame, outF));
  draw();
}
function setOut(frame) {
  outF = Math.min(last, Math.max(frame, inF));
  draw();
}
function step(frames) {
  video.pause();
  seek(now() + frames);
  follow();
}

// Dragging: near a marker moves it (and shows that frame), anywhere else scrubs
canvas.addEventListener("pointerdown", (event) => {
  const near = (t) => Math.abs(event.offsetX - xOf(t)) < 8;
  const grab = near(inF / fps) ? "in" : near((outF + 1) / fps) ? "out" : "playhead";
  video.pause();
  canvas.setPointerCapture(event.pointerId);
  const move = (e) => {
    const frame = frameAt(timeOf(Math.min(canvas.clientWidth, Math.max(0, e.offsetX))));
    if (grab === "in") setIn(frame), seek(inF);
    else if (grab === "out") setOut(frame - 1), seek(outF); // the cut sits under the mouse, after the frame kept
    else seek(frame);
  };
  if (grab === "playhead") move(event);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", () => canvas.removeEventListener("pointermove", move), { once: true });
});
canvas.addEventListener("pointermove", (event) => {
  const near = (t) => Math.abs(event.offsetX - xOf(t)) < 8;
  canvas.style.cursor = near(inF / fps) || near((outF + 1) / fps) ? "ew-resize" : "crosshair";
});
// ⌘- or Ctrl-scroll (and pinch) zooms around the mouse; scrolling moves along
canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  if (event.metaKey || event.ctrlKey) zoomTo(view.span * Math.exp(event.deltaY * 0.01), timeOf(event.offsetX));
  else pan(((event.deltaX || event.deltaY) / canvas.clientWidth) * view.span);
}, { passive: false });
$("#zoom").addEventListener("input", (event) => zoomTo(duration() / Math.pow(maxZoom(), Number(event.target.value))));

const togglePlay = () => (stopAt = null, video.paused ? video.play() : video.pause());
function playTrim() {
  seek(inF);
  stopAt = outF;
  video.play();
}
$("#set-in").addEventListener("click", () => setIn(now()));
$("#set-out").addEventListener("click", () => setOut(now()));
$("#play").addEventListener("click", togglePlay);
$("#play-trim").addEventListener("click", playTrim);
$("#reset").addEventListener("click", () => ((inF = 0), (outF = last), draw()));
$("#cancel").addEventListener("click", () => window.close());
$("#save").addEventListener("click", save);
addEventListener("resize", draw);
addEventListener("keydown", (event) => {
  if (!ready) return;
  if (event.target.matches?.("input[type=range]") && event.key.startsWith("Arrow")) event.target.blur();
  const keys = {
    ArrowLeft: () => step(event.shiftKey ? -Math.round(fps) : -1),
    ArrowRight: () => step(event.shiftKey ? Math.round(fps) : 1),
    ArrowUp: () => (video.pause(), seek(inF), follow()),
    ArrowDown: () => (video.pause(), seek(outF), follow()),
    i: () => setIn(now()),
    o: () => setOut(now()),
    p: playTrim,
    " ": togglePlay,
    "+": () => zoomTo(view.span / 2),
    "=": () => zoomTo(view.span / 2),
    "-": () => zoomTo(view.span * 2),
    Enter: save,
    Escape: () => window.close(),
  };
  const run = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key];
  if (run && !event.metaKey) event.preventDefault(), run();
});

/** Stores the trim: none when it's the whole video. */
async function save() {
  await window.dryfly.saveTrim({ id, inPoint: inF > 0 ? inF / fps : null, outPoint: outF < last ? (outF + 1) / fps : null, fps });
  window.close();
}

window.dryfly.get().then(async ({ show, programUrl }) => {
  const item = show.cart.find((entry) => entry.id === id);
  if (!item?.video) return window.close();
  $("#trim-title").textContent = document.title = `Trim ${item.title || item.fields?.name || "video"}`;
  const url = new URL(programUrl).origin + DryFlyShow.mediaPath(item);
  video.src = url;
  await new Promise((done) => video.addEventListener("loadedmetadata", done, { once: true }));
  fps = item.fps || (await measureFps());
  last = Math.max(0, Math.ceil(video.duration * fps - 1e-6) - 1);
  inF = item.inPoint ? Math.round(item.inPoint * fps) : 0;
  outF = item.outPoint ? Math.round(item.outPoint * fps) - 1 : last;
  view = { start: 0, span: duration() };
  seek(inF);
  ready = true;
  draw();
  loadWave(url).then((found) => ((wave = found), draw()), () => ((wave = false), draw()));
});
