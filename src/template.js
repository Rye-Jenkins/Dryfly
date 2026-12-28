// Fills a look's {{field}} placeholders with the operator's text, and its marked CSS variables with the operator's
// colours and numbers. Shared by the program page, the app and the tests.
//   --accent: #d83a52; /* @colour Accent */      a colour picker (written as #rrggbb)
//   --in-time: 0.6s; /* @number Entrance time */  a number, keeping the unit written after it
(function (root) {
  const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const escape = (text) => String(text).replace(/[&<>"']/g, (c) => ESCAPES[c]);
  const CONTROL = /(--[\w-]+)\s*:\s*([^;{}]+?)\s*;\s*\/\*\s*@(colou?r|number)\s+([^*]+?)\s*\*\//g;
  const NUMBER = /^(-?\d*\.?\d+)([a-z%]*)$/i;
  const HEX = /^#[0-9a-f]{6}$/i;

  /** The look's marked variables, in order, each once: { k, label, kind: "colour" or "num", def, unit }. */
  function controlsOf(markup) {
    const found = new Map();
    for (const [, k, value, kind, label] of markup.matchAll(CONTROL)) {
      if (found.has(k)) continue;
      if (kind !== "number") HEX.test(value) && found.set(k, { k, label, kind: "colour", def: value }); // a picker shows only #rrggbb
      else if (NUMBER.test(value)) found.set(k, { k, label: `${label} (${NUMBER.exec(value)[2] || "number"})`, kind: "num", def: Number(NUMBER.exec(value)[1]), unit: NUMBER.exec(value)[2] });
    }
    return [...found.values()];
  }

  /** The value a field puts in the CSS, or null to keep the look's own: only a #rrggbb colour or a plain number. */
  function cssValue(kind, value, unit) {
    if (kind === "number") return value !== "" && value !== null && Number.isFinite(Number(value)) ? `${Number(value)}${unit}` : null;
    return HEX.test(String(value ?? "")) ? value : null;
  }

  /** Returns the look's markup with its marked variables and {{name}} fields filled in; unknown fields become empty. */
  function fill(markup, fields) {
    return markup
      .replace(CONTROL, (match, k, value, kind, label) => {
        const set = cssValue(kind === "number" ? "number" : "colour", fields[k], NUMBER.exec(value)?.[2] ?? "");
        return set === null ? match : `${k}: ${set}; /* @${kind} ${label} */`;
      })
      .replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_match, name) => escape(fields[name] ?? ""));
  }

  /** Field names a look asks for, in order, each once. */
  function fieldsOf(markup) {
    return [...new Set([...markup.matchAll(/\{\{\s*([\w-]+)\s*\}\}/g)].map((match) => match[1]))];
  }

  const api = { fill, fieldsOf, controlsOf };
  if (typeof module !== "undefined") module.exports = api;
  else root.DryFlyTemplate = api;
})(this);
