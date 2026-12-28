// Renders build/icon.svg to build/icon.png (1024, transparent around the tile) and build/icon.icns, with the
// Electron Dryfly already has, so no image tools need installing. Run: npx electron build/render-icon.js
const { app, BrowserWindow } = require("electron");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

app.whenReady().then(async () => {
  const page = new BrowserWindow({ show: false, width: 1024, height: 1024, frame: false, transparent: true, webPreferences: { offscreen: true } });
  await page.loadFile(path.join(__dirname, "icon.svg"));
  await new Promise((done) => setTimeout(done, 500)); // let the offscreen page paint
  const image = await page.capturePage({ x: 0, y: 0, width: 1024, height: 1024 });
  if (image.getSize().width !== 1024) throw new Error(`Rendered at ${image.getSize().width} px, not 1024`);
  fs.writeFileSync(path.join(__dirname, "icon.png"), image.toPNG());

  const set = fs.mkdtempSync(path.join(os.tmpdir(), "dryfly-")) + "/icon.iconset";
  fs.mkdirSync(set);
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const px = size * scale;
      const name = `icon_${size}x${size}${scale === 2 ? "@2x" : ""}.png`;
      fs.writeFileSync(path.join(set, name), (px === 1024 ? image : image.resize({ width: px, height: px, quality: "best" })).toPNG());
    }
  }
  execFileSync("/usr/bin/iconutil", ["-c", "icns", set, "-o", path.join(__dirname, "icon.icns")]);
  console.log("Wrote build/icon.png and build/icon.icns");
  app.quit();
});
