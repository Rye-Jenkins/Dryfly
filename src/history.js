// Undo and redo for edits to the show. Each step keeps the show's edited parts before and after it, and undoing puts
// back only what that step changed: what's on air, and anything changed some other way since (by Companion, say), stays.
const { isDeepStrictEqual } = require("node:util");

const LIMIT = 100; // steps kept
const BURST = 1000; // ms: typing or dragging in one field is one step while the edits come closer together than this
// Not edits: this Mac's outputs and switcher, what's playing or next, and the project's name
const NOT_EDITS = ["ultrastudio", "ultrastudioState", "soundOffset", "switcher", "switcherState", "keyState", "playing", "standby", "loaded", "lastCue", "project"];
// Worked out by Dryfly, or on air: never a step by themselves
const DERIVED = new Set(["title", "missing", "stops", "fontsMissing", "live", "air", "run", "takenAt", "at"]);

const edits = (show) => structuredClone(Object.fromEntries(Object.entries(show).filter(([key]) => !NOT_EDITS.includes(key))));
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
/** A list of things with ids (graphics, cues, zones…), told apart by id wherever they are in it. */
const isList = (value) => Array.isArray(value) && value.every((entry) => isObject(entry) && entry.id !== undefined);
const ids = (list) => list.map((entry) => entry.id);
const byId = (list, id) => list.find((entry) => entry.id === id);

/** Where two versions differ, as paths of keys and ids: ["cart", "g1", "fields", "name"]. */
function changes(from, to, path = []) {
  if (isDeepStrictEqual(from, to)) return [];
  if (isList(from) && isList(to)) {
    const all = [...new Set([...ids(from), ...ids(to)])];
    const inside = all.flatMap((id) => (byId(from, id) && byId(to, id) ? changes(byId(from, id), byId(to, id), [...path, id]) : [[...path, id]]));
    const kept = (list, other) => ids(list).filter((id) => byId(other, id));
    return isDeepStrictEqual(kept(from, to), kept(to, from)) ? inside : [...inside, path];
  }
  if (isObject(from) && isObject(to)) return [...new Set([...Object.keys(from), ...Object.keys(to)])].filter((key) => !DERIVED.has(key)).flatMap((key) => changes(from[key], to[key], [...path, key]));
  return [path];
}

/** "now" with what changed between "from" and "to" set to how it is in "to". */
function apply(now, from, to) {
  if (isDeepStrictEqual(from, to)) return now;
  if (isList(now) && isList(from) && isList(to)) {
    const entry = (id) => (byId(now, id) && byId(from, id) ? apply(byId(now, id), byId(from, id), byId(to, id)) : structuredClone(byId(to, id)));
    if (isDeepStrictEqual(ids(from), ids(to))) return now.map((one) => (byId(to, one.id) ? entry(one.id) : one));
    return [...ids(to).map(entry), ...now.filter((one) => !byId(to, one.id) && !byId(from, one.id))];
  }
  if (isObject(now) && isObject(from) && isObject(to)) {
    const next = { ...now };
    for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) {
      const value = apply(now[key], from[key], to[key]);
      if (value === undefined) delete next[key];
      else next[key] = value;
    }
    return next;
  }
  return structuredClone(to);
}

const KINDS = { cart: "graphic", cues: "cue", stingers: "stinger", sounds: "sound", zones: "zone", animations: "animation", positions: "position", themes: "theme", theme: "show theme", slides: "slides address", data: "spreadsheet" };
/** What a step did, for the buttons ("Remove Ada"), and the entry it's about: one added or removed, else the first changed. */
function describe(paths, from, to) {
  const whole = paths.filter(([list, id, ...inside]) => id !== undefined && !inside.length && isList(to[list] ?? from[list]));
  // removing a theme or stinger also changes what used it: the entry that came or went says it best
  const [list, id] = whole[0] ?? paths[0];
  const [was, is] = [from[list], to[list]].map((value) => (isList(value) ? byId(value, id) : null));
  const entry = is ?? was;
  const verb = !entry ? (id === undefined && Array.isArray(to[list]) ? "Move" : "Change") : was && is ? "Edit" : is ? "Add" : "Remove";
  return { list, id: entry ? id : null, text: `${verb} ${entry?.title || entry?.name || KINDS[list] || list}` };
}

function createHistory() {
  let done = [];
  let undone = [];
  let last = null; // the newest edit's field and time, while the next could still belong to it

  /** Notes an edit that turned the show "before" into "after". */
  function record(before, after, now = Date.now()) {
    const [from, to] = [edits(before), edits(after)];
    const paths = changes(from, to);
    if (!paths.length) return;
    const field = JSON.stringify(paths);
    undone = [];
    if (last?.field === field && now - last.at < BURST) done.at(-1).to = to;
    else done = [...done, { from, to, ...describe(paths, from, to) }].slice(-LIMIT);
    last = { field, at: now };
  }
  /** The show with the last step undone (or redone), and which step that was; null when there's none. Call moved() once it's in use. */
  const peek = (show, redo) => {
    const step = (redo ? undone : done).at(-1);
    if (!step) return null;
    return { step, show: { ...show, ...apply(edits(show), redo ? step.from : step.to, redo ? step.to : step.from) } };
  };
  const moved = (redo) => {
    if (redo) done.push(undone.pop());
    else undone.push(done.pop());
    last = null;
  };
  const clear = () => ((done = []), (undone = []), (last = null));
  const state = () => ({ undo: done.at(-1)?.text ?? null, redo: undone.at(-1)?.text ?? null });
  return { record, peek, moved, clear, state };
}

module.exports = { createHistory };
