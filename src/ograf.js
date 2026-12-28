// OGraf graphics: the EBU's open format for broadcast graphics (https://ograf.ebu.io, version 1). A graphic is a folder
// with a manifest (name.ograf.json) and a web component; src/ograf.html runs it. This reads the manifest into what the
// show keeps, and turns the editor's fields into the data the graphic is sent.
(function (root) {
  const NUMBERS = ["number", "integer"];

  /** One property of the manifest's schema as editor fields. Objects become a field for each thing in them. */
  function fieldsOf(key, node, path) {
    const type = node.type;
    const label = node.title || key;
    if (type === "object" && node.properties) return propertyFields(node, path);
    const field = { k: path.join("."), path, label, type, hidden: Boolean(node.hidden) };
    const fallback = node.default;
    if (type === "boolean") return [{ ...field, kind: "select", opts: [["true", "Yes"], ["false", "No"]], def: String(Boolean(fallback)) }];
    if (type === "array" || type === "object") {
      // a list of plain texts is a line each; anything deeper is typed as JSON
      const lines = type === "array" && node.items?.type === "string";
      return [{ ...field, kind: "area", type: lines ? "lines" : "json", label: lines ? `${label} (one a line)` : `${label} (JSON)`, def: lines ? (fallback ?? []).join("\n") : JSON.stringify(fallback ?? (type === "array" ? [] : {}), null, 1) }];
    }
    if (Array.isArray(node.enum)) return [{ ...field, kind: "select", opts: node.enum.map((value) => [String(value), String(node.gddOptions?.labels?.[value] ?? value)]), def: String(fallback ?? node.enum[0]) }];
    if (NUMBERS.includes(type)) return [{ ...field, kind: "num", def: fallback ?? "" }];
    if (node.gddType === "color-rrggbb") return [{ ...field, kind: "colour", def: fallback ?? "#ffffff" }];
    return [{ ...field, ...(node.gddType === "multi-line" ? { kind: "area" } : {}), def: String(fallback ?? "") }];
  }
  const propertyFields = (schema, path = []) =>
    Object.entries(schema?.properties ?? {})
      .sort(([, a], [, b]) => (a.order ?? Infinity) - (b.order ?? Infinity) || 0)
      .flatMap(([key, node]) => fieldsOf(key, node ?? {}, [...path, key]));

  /** A manifest file's text as { name, main, steps, fields }. Throws a message for the operator when Dryfly can't play it. */
  function readManifest(text) {
    let manifest;
    try {
      manifest = JSON.parse(text);
    } catch {
      throw new Error("Its manifest isn't valid JSON.");
    }
    if (typeof manifest?.name !== "string" || typeof manifest.main !== "string") throw new Error("Its manifest has no name or no main file, so it isn't an OGraf graphic.");
    if (manifest.supportsRealTime === false) throw new Error("It's made for rendering video files, not for playing live.");
    if (manifest.renderRequirements?.length && manifest.renderRequirements.every((need) => need.accessToPublicInternet?.exact === true)) throw new Error("It needs the internet while it plays, and Dryfly keeps graphics on air offline.");
    return { name: manifest.name, main: manifest.main, steps: Number.isInteger(manifest.stepCount) ? manifest.stepCount : 1, fields: propertyFields(manifest.schema) };
  }

  const defaults = (ograf) => Object.fromEntries(ograf.fields.map((field) => [field.k, field.def]));

  /** A field's text as the kind of value the graphic's schema asks for; undefined when there's none to send. */
  function valueOf(field, text) {
    if (NUMBERS.includes(field.type)) {
      const number = Number(text);
      return text === "" || !Number.isFinite(number) ? undefined : field.type === "integer" ? Math.round(number) : number;
    }
    if (field.type === "boolean") return /^(true|yes|1)$/i.test(text);
    if (field.type === "lines") return String(text).split("\n").filter((line) => line.trim());
    if (field.type !== "json") return String(text);
    try {
      return JSON.parse(text);
    } catch {
      return JSON.parse(field.def); // half-typed: its own default
    }
  }
  /** The data a graphic is loaded or updated with, from its fields in the editor. */
  function dataOf(ograf, fields) {
    const data = {};
    for (const field of ograf.fields) {
      const value = valueOf(field, fields[field.k] ?? field.def);
      if (value === undefined) continue;
      let at = data;
      for (const key of field.path.slice(0, -1)) at = at[key] ??= {};
      at[field.path.at(-1)] = value;
    }
    return data;
  }

  const api = { readManifest, defaults, dataOf };
  if (typeof module !== "undefined") module.exports = api;
  else root.DryFlyOgraf = api;
})(this);
