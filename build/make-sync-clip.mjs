// Makes a sync test clip for setting Sound offset: 30 seconds at 1080p59.94, a white flash for one frame and a
// short 1 kHz beep at the very same moment, every second. Needs ffmpeg (brew install ffmpeg).
// Run: node build/make-sync-clip.mjs [where to save it], by default sync-test.mp4 here.
import { execFileSync } from "node:child_process";

const out = process.argv[2] ?? "sync-test.mp4";
const on = "lt(mod(t,1),1001/60000)"; // the first frame of each second
execFileSync("ffmpeg", [
  "-y", "-loglevel", "error",
  "-f", "lavfi", "-i", "color=c=black:s=1920x1080:r=60000/1001:d=30",
  "-f", "lavfi", "-i", "sine=f=1000:r=48000:d=30",
  "-vf", `drawbox=c=white:t=fill:enable='${on}'`,
  "-af", `volume=enable='not(${on})':volume=0`,
  "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", out,
], { stdio: "inherit" });
console.log(`Made ${out}`);
