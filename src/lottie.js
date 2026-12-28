// Lottie looks: animations made in a motion program (Glaxnimate, After Effects with Bodymovin, …) saved as Lottie
// JSON in looks/. A text layer whose text has {{placeholders}} becomes fields, as in an HTML look. Markers named "in"
// and "out" are the way in and out; without them the whole animation plays in and plays backwards out.
// Played with lottie-web's light build, which has no expressions, so a Lottie look runs no code. Shared by the app,
// the program page and the tests.
(function (root) {
  const PLACEHOLDER = /\{\{\s*([\w-]+)\s*\}\}/g;

  /** Every text document in the animation and its precomps: the { t: text } objects a text layer shows over time. */
  function* texts(data) {
    for (const layers of [data.layers ?? [], ...(data.assets ?? []).map((asset) => asset.layers ?? [])]) {
      for (const layer of layers) if (layer.ty === 5) for (const frame of layer.t?.d?.k ?? []) if (frame.s && typeof frame.s.t === "string") yield frame.s;
    }
  }

  /** Field names the animation's text asks for, in order, each once. */
  function fieldsOf(data) {
    return [...new Set([...texts(data)].flatMap((doc) => [...doc.t.matchAll(PLACEHOLDER)].map((match) => match[1])))];
  }

  /** A copy of the animation with its {{placeholders}} filled; unknown fields become empty. Lottie draws text as text, so nothing is escaped. */
  function fill(data, fields) {
    const copy = JSON.parse(JSON.stringify(data));
    // Lottie breaks lines on \r; what the operator types on two lines should too
    for (const doc of texts(copy)) doc.t = doc.t.replace(PLACEHOLDER, (_match, name) => String(fields[name] ?? "").replace(/\r?\n/g, "\r"));
    return copy;
  }

  /** Why the animation can't go to air, in plain words, or null. Nothing on air loads from a file or the internet. */
  function problem(data) {
    if (!data || typeof data !== "object" || !Array.isArray(data.layers) || !(data.w > 0 && data.h > 0)) return "it isn't a Lottie animation.";
    if ((data.assets ?? []).some((asset) => asset.p && !String(asset.p).startsWith("data:"))) return "it loads an image from a file. Embed images in the animation when you export it.";
    if ((data.fonts?.list ?? []).some((font) => font.fPath)) return "it loads a font from a file or the internet. Use fonts Dryfly bundles, without a font path.";
    return null;
  }

  /** The way in and out, as [first frame, last frame]; an animation without markers plays whole, then backwards. */
  function segments(data) {
    const marker = (name) => (data.markers ?? []).find((m) => String(m.cm).trim().toLowerCase() === name);
    const span = (m) => m && [m.tm, m.tm + Math.max(1, m.dr || 0)];
    const whole = [data.ip ?? 0, data.op];
    return { in: span(marker("in")) ?? whole, out: span(marker("out")) ?? null };
  }

  const api = { fieldsOf, fill, problem, segments };
  if (typeof module !== "undefined") module.exports = api;
  else root.DryFlyLottie = api;
})(this);
