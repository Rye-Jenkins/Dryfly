// Draws Dryfly's sample camera backgrounds: what might be on camera behind the graphics, for mocking up in the
// control window only (never on the program). Each is a 1920 × 1080 SVG: a softly blurred room, as a camera's depth
// of field would show it, and a sharper presenter. Run `node backdrops/make.js` to draw them again.
const fs = require("node:fs");
const path = require("node:path");

const W = 1920;
const H = 1080;
const rect = (x, y, w, h, fill, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const linear = (id, stops, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</linearGradient>`;
const radial = (id, stops) => `<radialGradient id="${id}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</radialGradient>`;
const glow = (cx, cy, rx, ry, id) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#${id})"/>`;
// A seeded random, so the scenes draw the same each time
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/** A presenter from the chest up: centre x, top of head y, scale, and their colours. */
function person(x, y, s, { skin = "#c99b7a", hair = "#2b2018", shirt = "#20324d", jacket = null, turn = 0 } = {}) {
  const hx = x + turn * 8 * s; // a head turned a little
  const cy = y + 66 * s; // middle of the face
  const neckTop = y + 118 * s;
  const base = y + 168 * s; // where the neck meets the shoulders
  const sh = 165 * s; // half the width across the shoulders, about three heads
  const body = `<path d="M${x - 34 * s} ${base} Q${x - 120 * s} ${base + 6 * s} ${x - sh} ${base + 52 * s} Q${x - sh - 22 * s} ${base + 90 * s} ${x - sh - 26 * s} ${base + 170 * s} L${x - sh - 40 * s} ${H} L${x + sh + 40 * s} ${H} L${x + sh + 26 * s} ${base + 170 * s} Q${x + sh + 22 * s} ${base + 90 * s} ${x + sh} ${base + 52 * s} Q${x + 120 * s} ${base + 6 * s} ${x + 34 * s} ${base} Z" fill="${jacket ?? shirt}"/>`;
  const opening = jacket ? `<path d="M${x - 40 * s} ${base} L${x} ${base + 150 * s} L${x + 40 * s} ${base} Z" fill="${shirt}"/>` : `<path d="M${x - 34 * s} ${base} Q${x} ${base + 34 * s} ${x + 34 * s} ${base} Z" fill="${skin}"/>`;
  const neck = `<path d="M${x - 27 * s} ${neckTop} L${x - 30 * s} ${base + 4 * s} Q${x} ${base + 18 * s} ${x + 30 * s} ${base + 4 * s} L${x + 27 * s} ${neckTop} Z" fill="${skin}"/>`;
  const neckShade = `<path d="M${x - 27 * s} ${neckTop} Q${x} ${neckTop + 26 * s} ${x + 27 * s} ${neckTop} Z" fill="#000" opacity="0.18"/>`;
  const ears = `<ellipse cx="${hx - 50 * s}" cy="${cy + 6 * s}" rx="${9 * s}" ry="${16 * s}" fill="${skin}"/><ellipse cx="${hx + 50 * s}" cy="${cy + 6 * s}" rx="${9 * s}" ry="${16 * s}" fill="${skin}"/>`;
  const face = `<path d="M${hx - 50 * s} ${cy - 10 * s} Q${hx - 52 * s} ${cy + 50 * s} ${hx} ${cy + 66 * s} Q${hx + 52 * s} ${cy + 50 * s} ${hx + 50 * s} ${cy - 10 * s} Q${hx + 48 * s} ${cy - 66 * s} ${hx} ${cy - 66 * s} Q${hx - 48 * s} ${cy - 66 * s} ${hx - 50 * s} ${cy - 10 * s} Z" fill="${skin}"/>`;
  const hairCap = `<path d="M${hx - 53 * s} ${cy + 2 * s} Q${hx - 60 * s} ${cy - 74 * s} ${hx} ${cy - 74 * s} Q${hx + 60 * s} ${cy - 74 * s} ${hx + 53 * s} ${cy + 2 * s} Q${hx + 44 * s} ${cy - 38 * s} ${hx + 10 * s} ${cy - 40 * s} Q${hx - 30 * s} ${cy - 44 * s} ${hx - 53 * s} ${cy + 2 * s} Z" fill="${hair}"/>`;
  const light = `<path d="M${hx + 8 * s} ${cy - 60 * s} Q${hx + 50 * s} ${cy - 20 * s} ${hx + 40 * s} ${cy + 40 * s} Q${hx + 20 * s} ${cy + 62 * s} ${hx} ${cy + 66 * s} Q${hx + 46 * s} ${cy + 20 * s} ${hx + 8 * s} ${cy - 60 * s} Z" fill="#fff" opacity="0.08"/>`;
  return `<g>${body}${opening}${neck}${neckShade}${ears}${face}${light}${hairCap}</g>`;
}

/** Rows of audience heads, dark against the stage, nearest at the bottom. */
function audience(rows, y0, dy, r0, colour = "#0d0a09") {
  let out = "";
  for (let row = 0; row < rows; row++) {
    const r = r0 * (1 + row * 0.25);
    const y = y0 + row * dy;
    for (let x = -r + rnd() * r; x < W + r; x += r * (2.2 + rnd() * 0.8)) {
      out += `<ellipse cx="${x}" cy="${y + rnd() * 8}" rx="${r * 0.82}" ry="${r}" fill="${colour}"/>`;
      out += `<ellipse cx="${x}" cy="${y + r * 2.2}" rx="${r * 1.9}" ry="${r * 1.3}" fill="${colour}"/>`;
    }
  }
  return out;
}

/** A field of soft light dots, like lights out of focus. */
function bokeh(n, y0, y1, colours, rMin = 14, rMax = 46) {
  let out = "";
  for (let i = 0; i < n; i++) out += `<circle cx="${rnd() * W}" cy="${y0 + rnd() * (y1 - y0)}" r="${rMin + rnd() * (rMax - rMin)}" fill="${colours[i % colours.length]}" opacity="${0.18 + rnd() * 0.4}"/>`;
  return out;
}

const scene = (defs, back, front = "", blur = 7) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs><filter id="soft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="${blur}"/></filter>
<radialGradient id="vignette" cx="0.5" cy="0.5" r="0.75"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></radialGradient>${defs}</defs>
<g filter="url(#soft)">${back}</g>${front}${rect(0, 0, W, H, "url(#vignette)")}
</svg>
`;

const SCENES = {
  // A lecture on a theatre stage: dark wood panelling, a warm wash, a big screen upstage, a lectern
  "lecture-stage": () =>
    scene(
      linear("wall", [[0, "#2a1810"], [1, "#4a2b18"]]) + radial("wash", [[0, "#ffcf8a", 0.55], [1, "#ffcf8a", 0]]) + linear("floor", [[0, "#5a3820"], [1, "#24150c"]]),
      rect(0, 0, W, H, "url(#wall)") +
        [...Array(12)].map((_, i) => rect(i * 165 + 20, 80, 130, 600, "#3a2214", `rx="6" opacity="0.8"`)).join("") +
        rect(560, 120, 800, 450, "#10141c", `rx="8"`) + rect(580, 140, 760, 410, "#1f3a66") + rect(640, 200, 420, 40, "#e8eef8", `opacity="0.7"`) + rect(640, 270, 600, 24, "#e8eef8", `opacity="0.4"`) + rect(640, 314, 520, 24, "#e8eef8", `opacity="0.4"`) +
        rect(0, 700, W, 380, "url(#floor)") + glow(960, 560, 900, 420, "wash") + rect(1380, 520, 170, 300, "#3b2416", `rx="10"`) + rect(1360, 500, 210, 40, "#4d301c", `rx="8"`),
      person(820, 330, 1.25, { skin: "#d8ab8a", hair: "#3a2a20", shirt: "#141414" }),
    ),
  // The same stage from the back of the house, over the audience's heads
  "lecture-wide": () =>
    scene(
      linear("wall", [[0, "#1d120b"], [1, "#3c2416"]]) + radial("wash", [[0, "#ffd9a0", 0.6], [1, "#ffd9a0", 0]]),
      rect(0, 0, W, H, "url(#wall)") + rect(360, 180, 1200, 420, "#5a3a22", `rx="6"`) + rect(520, 220, 880, 300, "#203d6b") + glow(960, 520, 700, 260, "wash") + rect(300, 600, 1320, 80, "#6b4426") + person(960, 400, 0.55, { shirt: "#151515" }) +
        audience(4, 760, 90, 26),
      "",
      4,
    ),
  // A news desk: blue set, a skyline on the wall, the anchor seated
  "news-desk": () =>
    scene(
      linear("set", [[0, "#0b1d3a"], [1, "#163566"]], 1, 0) + linear("desk", [[0, "#dfe6ee"], [1, "#9aa8b8"]]) + linear("sky", [[0, "#ff9e5e"], [1, "#2b4f8a"]]),
      rect(0, 0, W, H, "url(#set)") + rect(1080, 140, 700, 420, "url(#sky)", `rx="10"`) +
        [...Array(14)].map((_, i) => rect(1100 + i * 48, 560 - 80 - rnd() * 220, 40, 400, "#0f1e36")).join("") +
        bokeh(30, 80, 640, ["#5fa8ff", "#ffffff"]) + [...Array(6)].map((_, i) => rect(i * 300 - 40, 0, 8, 700, "#3d7bd9", `opacity="0.35"`)).join(""),
      person(700, 300, 1.15, { skin: "#b9876a", hair: "#1c1410", shirt: "#ffffff", jacket: "#1b2a44" }) + rect(0, 760, W, 320, "url(#desk)") + rect(0, 760, W, 14, "#3d7bd9"),
    ),
  // A podcast studio: two hosts, microphones on arms, acoustic panels, a warm lamp
  podcast: () =>
    scene(
      linear("wall", [[0, "#24201f"], [1, "#3a302b"]]) + radial("lamp", [[0, "#ffb562", 0.65], [1, "#ffb562", 0]]),
      rect(0, 0, W, H, "url(#wall)") + [...Array(5)].flatMap((_, c) => [...Array(3)].map((_, r) => rect(200 + c * 300, 90 + r * 190, 260, 170, c % 2 ? "#3c4a52" : "#5a3d34", `rx="6"`))).join("") +
        glow(1600, 300, 380, 300, "lamp") + bokeh(8, 100, 500, ["#ffd08a"], 20, 40) + `<text x="960" y="160" font-family="Arial" font-weight="700" font-size="60" fill="#ff4757" text-anchor="middle" opacity="0.8">ON AIR</text>`,
      person(560, 330, 1.05, { skin: "#e0b493", hair: "#5a3a1c", shirt: "#2f5d50" }) + person(1380, 360, 1.0, { skin: "#8d5e43", hair: "#140e0b", shirt: "#7a2f3a" }) +
        rect(700, 520, 16, 240, "#222", `transform="rotate(-25 708 520)"`) + rect(735, 470, 70, 120, "#111", `rx="35"`) + rect(1210, 540, 16, 240, "#222", `transform="rotate(25 1218 540)"`) + rect(1140, 490, 70, 120, "#111", `rx="35"`) +
        rect(0, 900, W, 180, "#1a1513"),
    ),
  // A keynote: a black stage under a huge gradient LED wall, the speaker small and lit
  keynote: () =>
    scene(
      linear("led", [[0, "#5b2cff"], [0.5, "#1f7bff"], [1, "#00d4ff"]], 1, 1) + radial("spot", [[0, "#ffffff", 0.35], [1, "#ffffff", 0]]),
      rect(0, 0, W, H, "#050507") + rect(160, 60, 1600, 640, "url(#led)", `rx="12"`) + `<text x="960" y="420" font-family="Arial" font-weight="800" font-size="120" fill="#fff" text-anchor="middle" opacity="0.9">Welcome</text>` +
        rect(0, 760, W, 320, "#0b0b10") + glow(960, 900, 380, 90, "spot"),
      person(960, 420, 0.95, { skin: "#c48f6c", hair: "#24180f", shirt: "#e9e9ea", jacket: "#16161b" }),
      5,
    ),
  // A classroom: green chalkboard with notes, a teacher in front
  classroom: () =>
    scene(
      linear("wall", [[0, "#d8d2c2"], [1, "#bfb6a2"]]),
      rect(0, 0, W, H, "url(#wall)") + rect(120, 120, 1680, 560, "#7a5432", `rx="6"`) + rect(140, 140, 1640, 520, "#2f4a3a") +
        `<g stroke="#e8e6dc" stroke-width="6" fill="none" opacity="0.75" stroke-linecap="round"><path d="M260 260 h420 M260 340 h300 M260 420 h380 M1080 250 q60 -80 120 0 t120 0 M1100 420 l120 -120 l120 120 z M1460 300 h200"/></g>` +
        `<text x="260" y="560" font-family="Comic Sans MS, Arial" font-size="64" fill="#e8e6dc" opacity="0.8">f(x) = 2x + 1</text>` + rect(0, 760, W, 320, "#8a7454"),
      person(1250, 330, 1.2, { skin: "#f0c6a2", hair: "#8a5a2b", shirt: "#3a5a8c" }),
    ),
  // A sanctuary or ceremony stage: warm haze, candles, soft light
  sanctuary: () =>
    scene(
      linear("haze", [[0, "#3b2a3c"], [1, "#a8705a"]]) + radial("warm", [[0, "#ffe2b0", 0.7], [1, "#ffe2b0", 0]]),
      rect(0, 0, W, H, "url(#haze)") + [...Array(7)].map((_, i) => rect(120 + i * 260, 0, 90, 720, "#5a3c3a", `opacity="0.55"`)).join("") + glow(960, 300, 520, 420, "warm") +
        rect(0, 720, W, 360, "#4a3026") + bokeh(40, 560, 760, ["#ffd27a", "#ffb04a"], 6, 18),
      person(960, 360, 1.05, { skin: "#a87458", hair: "#1a120e", shirt: "#f3ece2", jacket: "#3e4a5e" }),
    ),
  // A sports field at night: pitch, packed stands, floodlights
  stadium: () =>
    scene(
      linear("sky", [[0, "#06101f"], [1, "#1c3355"]]) + linear("pitch", [[0, "#3c8a3a"], [1, "#1f5a22"]]) + radial("flood", [[0, "#ffffff", 0.8], [1, "#ffffff", 0]]),
      rect(0, 0, W, H, "url(#sky)") + rect(0, 300, W, 300, "#26303d") + bokeh(260, 320, 590, ["#d84a4a", "#ffffff", "#3b6fd1", "#f2c94c"], 4, 9) + rect(0, 600, W, 480, "url(#pitch)") +
        [...Array(8)].map((_, i) => rect(0, 600 + i * 60, W, 30, "#2f7a30", `opacity="0.35"`)).join("") + glow(240, 140, 220, 120, "flood") + glow(1680, 140, 220, 120, "flood"),
      person(1300, 330, 1.15, { skin: "#7a4a33", hair: "#0d0907", shirt: "#ffffff", jacket: "#b3122e" }),
      6,
    ),
  // Outdoors on a campus: brick buildings, trees, an open sky
  campus: () =>
    scene(
      linear("sky", [[0, "#8fc3f0"], [1, "#e6f2fb"]]) + linear("grass", [[0, "#6aa04a"], [1, "#3f7a2e"]]),
      rect(0, 0, W, H, "url(#sky)") + rect(80, 260, 820, 520, "#9c4a32") + rect(1100, 300, 760, 480, "#a8553a") +
        [...Array(5)].flatMap((_, c) => [...Array(3)].map((_, r) => rect(140 + c * 150, 320 + r * 140, 70, 100, "#f2efe6"))).join("") +
        [...Array(5)].flatMap((_, c) => [...Array(3)].map((_, r) => rect(1160 + c * 140, 360 + r * 130, 64, 90, "#f2efe6"))).join("") +
        rect(0, 760, W, 320, "url(#grass)") + [...Array(7)].map((_, i) => `<circle cx="${i * 300 + rnd() * 80}" cy="${560 + rnd() * 80}" r="${140 + rnd() * 60}" fill="#2f6b2a" opacity="0.9"/>`).join(""),
      person(700, 330, 1.2, { skin: "#e3b18f", hair: "#2a1d14", shirt: "#a51c30" }),
      9,
    ),
  // A close interview: head and shoulders on the left third, deep warm bokeh behind
  interview: () =>
    scene(
      linear("room", [[0, "#1a2328"], [1, "#2d241e"]], 1, 0),
      rect(0, 0, W, H, "url(#room)") + bokeh(70, 0, H, ["#ffb35c", "#ffd9a0", "#6aa7c9"], 30, 90) + rect(1300, 200, 380, 600, "#3a2c22", `opacity="0.6"`),
      person(640, 160, 2.1, { skin: "#c08a68", hair: "#20150f", shirt: "#d9d4cc", jacket: "#2f3b45", turn: 1 }),
      14,
    ),
};

const out = path.join(__dirname);
for (const [name, draw] of Object.entries(SCENES)) {
  seed = name.length * 7919; // each scene its own, steady randomness
  fs.writeFileSync(path.join(out, `${name}.svg`), draw());
}
console.log(`Drew ${Object.keys(SCENES).length} backgrounds in ${out}`);
