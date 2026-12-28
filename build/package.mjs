// Makes dist/Dryfly.app: Electron's own app, renamed, with Dryfly and its UltraStudio helper inside, signed for this
// Mac only (ad hoc, no paid certificate). Run with npm run package, after npm run build:decklink.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
// A folder given (node build/package.mjs <folder>) builds there instead, leaving a running dist/Dryfly.app alone
const out = path.join(process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, "dist"), "Dryfly.app");
const resources = path.join(out, "Contents", "Resources");
const helper = path.join(root, "decklink", "dryfly-decklink");
const run = (command, ...args) => execFileSync(command, args, { stdio: ["ignore", "pipe", "inherit"] }).toString();

if (!fs.existsSync(helper)) throw new Error("Build the UltraStudio helper first: npm run build:decklink");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.dirname(out), { recursive: true });
run("ditto", path.join(root, "node_modules", "electron", "dist", "Electron.app"), out); // ditto keeps the frameworks' links
fs.rmSync(path.join(resources, "default_app.asar"));

// What Dryfly reads at run time, and only the packages it runs with (no Electron, no tests, no test decks)
const app = path.join(resources, "app");
for (const entry of ["package.json", "src", "looks", "fonts", "backdrops", "stinger-sounds", "design"]) fs.cpSync(path.join(root, entry), path.join(app, entry), { recursive: true });
const modules = run("npm", "ls", "--omit=dev", "--all", "--parseable", "--prefix", root).split("\n").map((line) => path.relative(root, line.trim()));
for (const module of modules.filter((m) => /^node_modules\/(@[^/]+\/)?[^/@]+$/.test(m))) fs.cpSync(path.join(root, module), path.join(app, module), { recursive: true });
fs.copyFileSync(helper, path.join(resources, "dryfly-decklink"));
fs.copyFileSync(path.join(root, "build", "icon.icns"), path.join(resources, "electron.icns"));

// Electron counts itself packaged (app.isPackaged) only when its program isn't called Electron
fs.renameSync(path.join(out, "Contents", "MacOS", "Electron"), path.join(out, "Contents", "MacOS", "Dryfly"));
const plist = path.join(out, "Contents", "Info.plist");
for (const [key, value] of [["CFBundleExecutable", "Dryfly"], ["CFBundleName", "Dryfly"], ["CFBundleDisplayName", "Dryfly"], ["CFBundleIdentifier", "app.dryfly"], ["CFBundleShortVersionString", pkg.version], ["CFBundleVersion", pkg.version]])
  run("/usr/libexec/PlistBuddy", "-c", `Set :${key} ${value}`, plist);
run("codesign", "--force", "--deep", "--sign", "-", out);
console.log(`Made ${path.relative(root, out)}. Drag it to Applications.`);
