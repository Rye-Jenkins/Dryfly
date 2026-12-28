// The Claude window: chat with Claude to make themes and looks, see each draft (themes drawn by the engine on sample
// graphics, looks in a preview of the stage), pick among options, and save. The chat itself lives in the main process.

const $ = (selector) => document.querySelector(selector);
const el = (tag, props) => Object.assign(document.createElement(tag), props);
const IDEAS = ["A warm theatre preset, burgundy and gold", "A clean preset for a tech talk", "A stinger for the top of the show", "Something playful for a kids' show", "A countdown graphic for the break"];
const SAMPLES = ["lower", "quote", "breaking", "upnext"]; // the graphics a theme draft is shown on
const MAX_BYTES = 5 * 1024 * 1024;

let state = { kind: null, drafts: [], pick: 0, fields: [] };
let programUrl = "";
let pictures = []; // attached, not sent yet: { type, data (base64), url (for the thumbnail) }
let busy = false;

// ---------- the chat ----------
function say(role, text, attached = []) {
  $("#ideas").hidden = true; // once the chat has started, the examples step aside
  const item = el("li", { className: role, textContent: text });
  for (const picture of attached) item.append(el("img", { src: picture.url, alt: "Attached picture" }));
  $("#messages").append(item);
  item.scrollIntoView({ block: "end" });
}
function setBusy(on) {
  busy = on;
  $("#send").disabled = on;
  $("#working").hidden = !on;
}
async function send(text) {
  const words = text.trim();
  if (!words || busy) return;
  const attached = pictures;
  say("you", words, attached);
  $("#words").value = "";
  pictures = [];
  showPending();
  setBusy(true);
  const result = await window.dryfly.claudeSend({ text: words, pictures: attached.map(({ type, data }) => ({ type, data })), pick: state.pick });
  setBusy(false);
  if (result.said) say("claude-says", result.said);
  if (result.error) say("problem", result.error);
  for (const note of result.skipped ?? []) say("problem", note);
  if (result.drafts) {
    state = { kind: result.kind, drafts: result.drafts, pick: 0, fields: result.fields ?? [] };
    $("#words").placeholder = { theme: "Ask for a change: warmer gold, rounder panels, a bolder name…", stinger: "Ask for a change: faster, hexagons, more gold…", look: "Ask for a change: bigger title, slower entrance…" }[result.kind];
    $("#saved").textContent = "";
    show();
  }
  $("#words").focus();
}

// ---------- pictures ----------
function attach(files) {
  for (const file of files) {
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) continue;
    if (file.size > MAX_BYTES) {
      say("problem", `${file.name} is bigger than 5 MB. Try a smaller picture or a screenshot of it.`);
      continue;
    }
    const reader = new FileReader();
    reader.onload = () => {
      pictures = [...pictures, { type: file.type, data: String(reader.result).split(",")[1], url: reader.result }].slice(-4);
      showPending();
    };
    reader.readAsDataURL(file);
  }
}
function showPending() {
  $("#pending").hidden = !pictures.length;
  $("#pending").replaceChildren(
    ...pictures.map((picture, index) => {
      const remove = el("button", { type: "button", title: "Remove this picture" });
      remove.append(el("img", { src: picture.url, alt: "Attached picture" }));
      remove.addEventListener("click", () => ((pictures = pictures.filter((_, i) => i !== index)), showPending()));
      return remove;
    }),
  );
}

// ---------- drafts ----------
const draftId = (index) => `claude-draft-${index}`;
const stages = new Map(); // canvas → its drawer (ctx, width, height, now)
function show() {
  const { kind, drafts, pick } = state;
  $("#empty").hidden = Boolean(kind);
  $("#save").hidden = !kind;
  $("#theme-draft").hidden = kind !== "theme";
  $("#look-draft").hidden = kind !== "look";
  $("#stinger-draft").hidden = kind !== "stinger";
  $("#options").hidden = kind === "look" || drafts.length < 2;
  $("#save-use").hidden = kind !== "theme";
  $("#save-label").textContent = { theme: "Save theme as", stinger: "Save stinger as", look: "Save look as" }[kind] ?? "Save as";
  stages.clear();
  if (kind === "theme") {
    drafts.forEach((theme, index) => (LTE.THEMES[draftId(index)] = { ...theme, pals: [{ n: theme.name }] }));
    for (const theme of drafts) loadFonts([[theme.f.d, theme.f.dw], [theme.f.b, theme.f.bw], [theme.f.b, 700]]);
    options(drafts, (theme) => theme.note || "", (index) => themeStage({ type: "lower", fields: LTE.defaults("lower"), theme: draftId(index), palette: 0 }));
    $("#theme-draft").replaceChildren(
      ...SAMPLES.filter((type) => LTE.TYPES[type]).map((type) => stage(themeStage({ type, fields: LTE.defaults(type), theme: () => draftId(state.pick), palette: 0 }))),
    );
  }
  if (kind === "stinger") {
    for (const stinger of drafts) loadFonts([[`"${stinger.fonts.fontHead}"`, stinger.fonts.wHead], [`"${stinger.fonts.fontSub}"`, stinger.fonts.wSub]]);
    options(drafts, (stinger) => [stinger.head, stinger.sub].filter(Boolean).join(" · "), (index) => stingerStage(() => drafts[index]));
    $("#stinger-draft").replaceChildren(stage(stingerStage(() => state.drafts[state.pick])));
  }
  if (kind === "look") {
    $("#look-preview").src = `${new URL(programUrl).origin}/src/draft.html?${Date.now()}`;
    $("#look-fields").textContent = state.fields.length ? `Fields to fill in: ${state.fields.join(", ")}.` : "No fields to fill in.";
  }
  $("#name").value = kind === "look" ? "" : drafts[pick].name;
  if (!frame) frame = requestAnimationFrame(draw);
}
/** The row of options to pick from, each a small moving preview. */
function options(drafts, note, drawer) {
  $("#options").replaceChildren(
    ...drafts.map((draft, index) => {
      const option = el("button", { type: "button" });
      option.setAttribute("role", "radio");
      option.setAttribute("aria-checked", String(index === state.pick));
      option.append(stage(drawer(index)), el("strong", { textContent: draft.name }), el("span", { textContent: note(draft) }));
      option.addEventListener("click", () => ((state.pick = index), show()));
      return option;
    }),
  );
}
const stage = (drawer) => {
  const canvas = el("canvas", { className: "stage" });
  stages.set(canvas, drawer);
  return canvas;
};
// A theme canvas plays its graphic in, holds it, plays it out, and again
const themeStage = (cfg) => (ctx, w, h, now) => {
  const t = (now / 1000) % 3.4;
  ctx.setTransform(w / LTE.W, 0, 0, h / LTE.H, 0, 0);
  LTE.render(ctx, { ...cfg, theme: typeof cfg.theme === "function" ? cfg.theme() : cfg.theme }, { p: LTE.phaseAt(t, { in: 0.7, hold: 1.8, out: 0.5 }), time: t, now: new Date() });
};
// A stinger canvas plays it through at 59.94 fps, with a beat of nothing before it plays again
const stingerStage = (stinger) => (ctx, w, h, now) => {
  const s = DryFlyStinger.settings(stinger());
  const frame = Math.floor(((now / 1000) % (s.frames / s.fps + 0.8)) * s.fps);
  if (frame < s.frames) Stinger50.renderStinger(ctx, w / Stinger50.W, frame, s);
};
function loadFonts(specs) {
  for (const [family, weight] of specs) document.fonts.load(`${weight} 40px ${family}`).catch(() => {});
}
let frame = 0;
function draw(now) {
  frame = 0;
  if (!stages.size) return;
  for (const [canvas, drawer] of stages) {
    if (!canvas.isConnected) continue;
    const ratio = devicePixelRatio || 1;
    const [w, h] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
    if (!w || !h) continue;
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    const ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    try {
      drawer(ctx, w, h, now);
    } catch (error) {
      console.error(error); // a draft the engine can't draw shows nothing rather than stopping the others
    }
  }
  frame = requestAnimationFrame(draw);
}

// ---------- saving ----------
async function save(useNow) {
  const result = await window.dryfly.claudeSave({ name: $("#name").value, pick: state.pick, useNow });
  if (result.error) return ($("#saved").textContent = result.error);
  $("#saved").textContent =
    { theme: `Saved. ${result.saved} is under Your themes${useNow ? " and is now the show theme" : ""}.`, stinger: `Saved. ${result.saved} is on the Stingers tab, ready for a cue.`, look: `Saved. ${result.saved} is under Add graphic.` }[result.kind];
}

// ---------- wiring ----------
$("#ideas").replaceChildren(
  ...IDEAS.map((idea) => {
    const button = el("button", { type: "button", textContent: idea });
    button.addEventListener("click", () => send(idea));
    return button;
  }),
);
$("#composer").addEventListener("submit", (event) => (event.preventDefault(), send($("#words").value)));
$("#words").addEventListener("keydown", (event) => event.key === "Enter" && !event.shiftKey && (event.preventDefault(), send($("#words").value)));
$("#attach").addEventListener("click", () => $("#file").click());
$("#file").addEventListener("change", (event) => (attach(event.target.files), (event.target.value = "")));
const chat = $(".chat");
chat.addEventListener("dragover", (event) => (event.preventDefault(), chat.classList.add("drop")));
chat.addEventListener("dragleave", () => chat.classList.remove("drop"));
chat.addEventListener("drop", (event) => (event.preventDefault(), chat.classList.remove("drop"), attach(event.dataTransfer.files)));
document.addEventListener("paste", (event) => attach([...event.clipboardData.files]));
$("#save").addEventListener("submit", (event) => (event.preventDefault(), save(false)));
$("#save-use").addEventListener("click", () => save(true));
$("#new-chat").addEventListener("click", async () => {
  if (busy) return;
  await window.dryfly.claudeNew();
  state = { kind: null, drafts: [], pick: 0, fields: [] };
  $("#messages").replaceChildren($("#messages .intro"));
  $("#ideas").hidden = false;
  $("#words").placeholder = IDEAS[0];
  show();
});
window.dryfly.claudeState().then((now) => {
  programUrl = now.programUrl;
  for (const entry of now.log) say(entry.role, entry.text);
  if (now.kind) (state = now), show();
});
