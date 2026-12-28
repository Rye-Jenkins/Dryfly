const { BrowserWindow, app } = require("electron");
const { spawn } = require("node:child_process");
const readline = require("node:readline");
const path = require("node:path");
const fs = require("node:fs");

// In a packaged Dryfly.app the helper sits in Contents/Resources, outside the app's archive, so it can run
const HELPER = app?.isPackaged ? path.join(process.resourcesPath, "dryfly-decklink") : path.join(__dirname, "..", "decklink", "dryfly-decklink");
const W = 1920;
const H = 1080;
const RETRY = 3000; // ms before trying again after the output stops, e.g. a cable knocked out
const REOPEN = 500; // ms before drawing the program again after its page crashed or hung

/**
 * Sends the program page out of the UltraStudio as fill and key, with no OBS: a hidden offscreen window renders
 * the page and decklink/dryfly-decklink plays its frames. Reports "starting", "on", or "error" with a message.
 * If the page crashes or hangs, the helper keeps repeating its last frame while the page is opened again.
 * Returns stop().
 */
function startUltraStudio({ url, onState, log = console.error }) {
  let stopped = false;
  let helper = null;
  let page = null;
  let retry = null;

  function openPage(mine) {
    if (stopped || helper !== mine) return;
    page = new BrowserWindow({ show: false, width: W, height: H, frame: false, transparent: true, webPreferences: { offscreen: true, backgroundThrottling: false } });
    const current = page;
    current.webContents.setAudioMuted(true); // a video in the slides must not play out of the Mac's speakers
    current.webContents.setFrameRate(60);
    let full = false; // the pipe is full: skip frames until it drains; the helper repeats the last one meanwhile
    mine.stdin.on("drain", () => (full = false));
    current.webContents.on("paint", (_event, _dirty, image) => {
      const size = image.getSize();
      if (full || size.width !== W || size.height !== H || helper !== mine) return;
      full = !mine.stdin.write(image.toBitmap());
    });
    const reopen = (why) => {
      if (page !== current) return;
      log(`UltraStudio: the program page ${why}; opening it again`);
      page = null;
      if (!current.isDestroyed()) current.destroy();
      setTimeout(() => openPage(mine), REOPEN);
    };
    current.webContents.on("render-process-gone", (_event, details) => reopen(`stopped (${details.reason})`));
    current.webContents.on("unresponsive", () => reopen("stopped responding"));
    current.loadURL(url);
  }

  function run() {
    if (!fs.existsSync(HELPER)) return onState("error", "The UltraStudio helper isn't built yet: run npm run build:decklink (see the README).");
    if (!retry) onState("starting", "Starting…"); // a retry keeps showing why it stopped until it's back on
    let said = "";
    let device = "";
    const mine = (helper = spawn(HELPER, [], { stdio: ["pipe", "pipe", "inherit"] }));
    mine.stdin.on("error", () => {}); // the helper quit; its exit handler reports why
    readline.createInterface({ input: mine.stdout }).on("line", (line) => {
      said = line;
      if (line.startsWith("ready ")) (device = line.slice(6)), onState("on", `Sending fill and key to the ${device}.`);
      // The helper says how many frames went out late or were dropped since it started, each time the count grows
      if (line.startsWith("late ")) onState("on", `Sending fill and key to the ${device}. ${lateText(Number(line.slice(5)))}`);
    });
    mine.on("exit", () => {
      helper = null;
      page?.destroy();
      page = null;
      if (stopped) return;
      onState("error", said.startsWith("error ") ? said.slice(6) : "The UltraStudio output stopped.");
      retry = setTimeout(run, RETRY);
    });
    openPage(mine);
  }

  run();
  return () => {
    stopped = true;
    clearTimeout(retry);
    helper?.stdin.end();
    page?.destroy();
  };
}

/** "1 frame late or dropped since it started." The count only grows while the output runs. */
const lateText = (count) => `${count} frame${count === 1 ? "" : "s"} late or dropped since it started: this Mac may be too busy.`;

module.exports = { startUltraStudio, lateText };
