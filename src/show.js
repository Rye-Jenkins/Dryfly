// What taking, clearing and firing cues do to the show. Shared by the app (timers, cues) and the control window.
(function (root) {
  const DEFAULT_THEME = { theme: "glass", palette: 0 };

  /** The theme a graphic uses: its own if it forces one, otherwise the show's. */
  function themeOf(item, show) {
    return item.theme ? { theme: item.theme, palette: item.palette ?? 0 } : (show.theme ?? DEFAULT_THEME);
  }

  /** The part of a graphic that goes on air, copied at Take and Update, so later edits wait. */
  function snapshot(item, show) {
    const fields = JSON.parse(JSON.stringify(item.fields));
    // size (Scale) in percent, none is 100; x and y move it from its usual place, in program pixels; hold in seconds
    const settings = { size: item.size, x: item.x, y: item.y, hold: item.hold || undefined };
    if (item.look || item.image || item.video || item.presentation || item.model || item.ograf) return { fields, ...settings };
    const theme = themeOf(item, show);
    const own = show.themes?.find((entry) => entry.id === theme.theme); // one of the show's own: a copy goes with it
    const tuning = Object.fromEntries(TUNING.map((key) => [key, item[key]]));
    return own ? { ...theme, own: JSON.parse(JSON.stringify(own)), fields, ...settings, ...tuning } : { ...theme, fields, ...settings, ...tuning };
  }

  // A theme graphic's own changes to its theme, none meaning the theme's: heading and text size and padding in percent
  // of the theme's, tracking in pixels added to its letter spacing, opacity in percent for its panels
  const TUNING = ["headingSize", "textSize", "padding", "tracking", "opacity"];

  /**
   * The theme to draw a graphic with: its theme, or when the graphic changes any of TUNING, a copy of that theme in
   * the graphic's colours with those changes, put in the engine under a name of its own. The theme itself is never changed.
   */
  function tunedTheme(LTE, theme, palette, tuning = {}) {
    const base = LTE.THEMES[theme];
    const { headingSize = 100, textSize = 100, padding = 100, tracking = 0, opacity } = tuning;
    if (!base || TUNING.every((key) => tuning[key] == null)) return theme;
    const id = `${theme}~${JSON.stringify([palette, ...TUNING.map((key) => tuning[key] ?? null)])}`;
    const f = { ...base.f, ds: ((base.f.ds || 1) * headingSize) / 100, bs: ((base.f.bs || 1) * textSize) / 100 };
    const c = LTE.palColors(theme, palette);
    const fade = (colour) => {
      const [r, g, b] = LTE.parseCol(colour);
      return `rgba(${r},${g},${b},${opacity / 100})`;
    };
    if (opacity != null) for (const k of ["main", "alt"]) if (c[k] && c[k] !== "none") c[k] = Array.isArray(c[k]) ? c[k].map(fade) : fade(c[k]);
    // made again each time, so an edit to one of the show's own themes shows; no palettes, its colours are in c
    LTE.THEMES[id] = { ...base, f, c, pals: undefined, pad: ((base.pad || 1) * padding) / 100, track: (base.track || 0) + tracking };
    return id;
  }

  function take(item, now, show) {
    if (item.ograf && !item.live) item.at = 0; // an OGraf graphic starts at its first step; a presentation stays where it was
    item.live = true;
    item.air = snapshot(item, show);
    item.takenAt = now; // a timed graphic clears itself "hold" seconds after this
  }

  function clear(item) {
    item.live = false;
  }

  /**
   * Fires a cue: takes and clears its graphics and moves the slides. A graphic already on air that the cue takes
   * gets the cue's version of it and its timer starts again.
   */
  function fireCue(show, cue, now) {
    for (const action of cue.actions) {
      const item = show.cart.find((entry) => entry.id === action.item);
      if (!item) continue; // the graphic was removed after the cue was made
      if (action.do === "take" && item.missing) continue; // its file is missing: nothing would show
      if (action.do === "take") take(item, now, show);
      if (action.do === "clear") clear(item);
      if (action.do === "next") step(item, 1);
    }
    if (cue.slides) Object.assign(show.slides, { position: cue.slides, animation: cue.animation ?? null });
  }

  // Presentations: a built deck the operator steps through. "stops" is every place the deck's Next lands, in order,
  // as [slide, build], read from the deck itself; "at" is the stop it's on, kept in the show so a reload comes back to it.

  /** The stop a presentation is on, as [slide, build], kept inside the deck if it was rebuilt shorter; null before it's been read. */
  function stopAt(item) {
    const stops = item.stops ?? [];
    return stops.length ? stops[Math.max(0, Math.min(item.at ?? 0, stops.length - 1))] : null;
  }

  /** Whether a graphic has steps to go through: a presentation, or an OGraf graphic with more than one (-1 is any number). */
  const stepped = (item) => Boolean(item.presentation || (item.ograf && (item.ograf.steps > 1 || item.ograf.steps < 0)));

  /** Moves a presentation or OGraf graphic by "by" stops (1 is Next step, -1 Previous step), stopping at its first and last. */
  function step(item, by) {
    const last = item.ograf ? (item.ograf.steps < 0 ? Infinity : Math.max(0, item.ograf.steps - 1)) : Math.max(0, (item.stops?.length ?? 1) - 1);
    item.at = Math.max(0, Math.min((item.at ?? 0) + by, last));
  }

  /** "Slide 3, step 2 of 4": its slide, and which of that slide's stops it's on. */
  function stepText(item) {
    if (item.ograf) return `Step ${(item.at ?? 0) + 1}${item.ograf.steps > 0 ? ` of ${item.ograf.steps}` : ""}`;
    const at = stopAt(item);
    if (!at) return "Not read yet";
    const same = item.stops.filter((stop) => stop[0] === at[0]);
    return `Slide ${at[0] + 1}, step ${same.indexOf(at) + 1} of ${same.length}`;
  }

  /** Where an image's, video's or model's file is served: a linked one by its graphic's id (its file too, so a relinked one loads anew), an older copy by its file name. */
  const mediaPath = (item) => (item.path ? `/media/${encodeURIComponent(item.id)}?file=${encodeURIComponent(item.path)}` : `/${item.video ? "videos" : "images"}/${encodeURIComponent(item.video ?? item.image)}`);

  /**
   * Seconds a video is on screen once it appears: its first frame held, its play, its last frame held. One held
   * until cleared counts to its last frame, so auto-follow moves on once it's there.
   */
  const videoLength = (item) => (item.holdStart || 0) + playLength(item) + (item.holdUntilCleared ? 0 : item.holdEnd || 0);
  /** Seconds a video plays: from its in point to its out point, or all of it when they aren't set. */
  function playLength(item) {
    return Math.max(0, (item.outPoint ?? item.duration ?? 0) - (item.inPoint || 0));
  }

  /** When a video's run is at its in point (ms): after its first frame's hold, or before it starts if it was loaded to a time. */
  const playFrom = (item) => item.run.playFrom ?? item.run.startAt + (item.holdStart || 0) * 1000;

  /**
   * A video's run, worked out after every change to the show: { taken, startAt, playFrom, endAt, outAt } in ms, when it
   * appears, when it's at its in point, when its last held frame ends and when it goes, and whether a stinger covers each (inStinger, outStinger).
   * A head or tail stinger sets the time to its cut; play(stinger id) returns that cut, or null or throws when it can't
   * play, and the video then uses its way in or out at "now". The app starts a video's tail stinger early ("ending"),
   * so its cut lands on endAt; if it can't play then, the video stays until endAt and takes its way out.
   */
  function runVideo(item, now, play) {
    const cut = (id) => {
      try {
        return id ? (play(id) ?? null) : null;
      } catch {
        return null;
      }
    };
    if (item.live && item.run?.taken !== item.takenAt) {
      const at = cut(item.headStinger);
      const startAt = at ?? now;
      // Load to: a time in the video this Take starts from, used once; it skips the first frame's hold
      const from = Math.max(0, Math.min((item.loadAt ?? 0) - (item.inPoint || 0), playLength(item)));
      delete item.loadAt;
      const playFrom = startAt + (from ? -from : item.holdStart || 0) * 1000;
      const endAt = playFrom + (playLength(item) + (item.holdUntilCleared ? 0 : item.holdEnd || 0)) * 1000;
      item.run = { taken: item.takenAt, startAt, playFrom, endAt, inStinger: at !== null, outAt: null, outStinger: false };
    } else if (!item.live && item.run && item.run.outAt === null) {
      const at = cut(item.tailStinger);
      Object.assign(item.run, { outAt: at ?? (item.run.ending ? Math.max(now, item.run.endAt) : now), outStinger: at !== null });
    }
  }

  /**
   * How long a cue runs once fired: its longest timed graphic. Auto-follow fires the next cue after this. A video
   * runs to its last held frame, after its head stinger's cut, unless Stay on air clears it sooner.
   */
  function cueLength(show, cue) {
    let longest = 0;
    for (const action of cue.actions) {
      const item = show.cart.find((entry) => entry.id === action.item);
      if (action.do !== "take" || !item) continue;
      const head = item.video ? ((show.stingers ?? []).find((entry) => entry.id === item.headStinger)?.cutAt ?? 0) : 0;
      const video = item.video ? head + videoLength(item) : 0;
      const length = item.hold > 0 ? (video ? Math.min(video, item.hold) : item.hold) : video;
      longest = Math.max(longest, length);
    }
    return longest;
  }

  /**
   * Finds a graphic or cue the way a remote command names it: by its number in the list (1 is first), its id, or
   * its name (case doesn't matter). Numbers change when the list is reordered; ids and names don't.
   */
  function find(list, ref, nameOf) {
    const text = String(ref).trim();
    if (/^\d+$/.test(text)) return list[Number(text) - 1];
    return list.find((entry) => entry.id === text) ?? list.find((entry) => (nameOf(entry) ?? "").toLowerCase() === text.toLowerCase());
  }

  /** Moves one entry of a list to a new place, as drag-to-reorder does. */
  function move(list, from, to) {
    const [entry] = list.splice(from, 1);
    list.splice(to, 0, entry);
    return list;
  }

  /** Takes an entry out of a list ("cart", "cues", "stingers" or "sounds"), and a graphic or stinger out of the cues using it. */
  function removeEntry(show, list, id) {
    show[list] = show[list].filter((entry) => entry.id !== id);
    for (const cue of show.cues) {
      if (list === "cart") cue.actions = cue.actions.filter((action) => action.item !== id);
      if (list === "stingers" && cue.stinger === id) cue.stinger = null;
    }
  }

  /**
   * Where GO is once an edit turns the cues "before" into "after": still on the same cue, or if that one was removed, on
   * the next one left. Past the last cue, it stays at the end, on any cues just added there. "fired" says, for cues
   * removed earlier, whether GO had passed them: one put back right where GO is fires next only if it hadn't.
   */
  function standbyAfter(before, standby, after, fired = new Map()) {
    const known = (cue) => before.some((entry) => entry.id === cue.id);
    const next = before.slice(standby).find((cue) => after.some((entry) => entry.id === cue.id));
    let index = next ? after.findIndex((entry) => entry.id === next.id) : after.findLastIndex(known) + 1;
    while (index < after.length && !known(after[index]) && fired.get(after[index].id) === true) index += 1;
    while (index > 0 && !known(after[index - 1]) && fired.get(after[index - 1].id) === false) index -= 1;
    return index;
  }

  // What stays with this Mac when another project opens: its outputs and switcher, and anything playing now
  const MACHINE = ["ultrastudio", "ultrastudioState", "soundOffset", "switcher", "switcherState", "playing"];
  /** A saved project opened in place of the current show: nothing of it on air, its first cue next, this Mac's settings kept. */
  function openProject(current, saved) {
    const next = { ...saved, standby: 0, loaded: null, lastCue: null, cart: saved.cart.map((item) => ({ ...item, live: false, run: null })) };
    for (const key of MACHINE) next[key] = current[key];
    return next;
  }

  /**
   * GO and cues, with the app's timers and switcher passed in so they can be tested: later(key, seconds, run) waits,
   * playStinger(stinger) plays it and returns when (ms) it cuts, or throws when it can't, takeItem(item) takes a graphic
   * or throws when it can't, and changed() saves the show and tells every window. getShow() is the show now: opening a
   * project or an edit replaces it.
   */
  function cueRunner({ getShow, later, playStinger, takeItem, changed }) {
    /** Fires the next cue after its wait, then moves on: auto-continue goes straight to the one after, auto-follow once this one ends. */
    function nextCue() {
      const show = getShow();
      const cue = show.cues[show.standby];
      if (!cue) return;
      show.standby += 1; // GO again fires the next one, even while this one waits
      changed();
      fireCueNow(cue, true);
    }
    /** Fires one cue after its wait, under its stinger. Only GO (chain) goes on to the next cue; a cue's own Fire leaves the list where it is. */
    function fireCueNow(cue, chain) {
      const fire = () => {
        const show = getShow();
        fireCue(show, cue, Date.now());
        show.lastCue = cue.id;
        changed();
        if (chain && cue.next === "follow") later(`follow:${cue.id}:${Date.now()}`, cueLength(show, cue), nextCue);
      };
      later(`cue:${cue.id}:${Date.now()}`, cue.wait || 0, () => {
        const stinger = getShow().stingers.find((entry) => entry.id === cue.stinger);
        if (!stinger) {
          fire();
          if (chain && cue.next === "continue") nextCue();
          return;
        }
        // The graphics change at the cut, hidden under the stinger. If it can't play, they change now.
        try {
          const cutAt = playStinger(stinger);
          changed();
          later(`cut:${cue.id}:${cutAt}`, (cutAt - Date.now()) / 1000, fire);
        } catch (error) {
          console.error(error.message);
          fire();
        }
        if (chain && cue.next === "continue") nextCue();
      });
    }
    /** GO: takes the loaded graphic instead of firing a cue, leaving the cue list where it is; else fires the next cue. */
    function go() {
      const show = getShow();
      if (!show.loaded) return nextCue();
      const item = show.cart.find((entry) => entry.id === show.loaded);
      if (item) takeItem(item); // a missing file refuses here and stays loaded, so the operator can relink it
      show.loaded = null;
    }
    return { go, fireCueNow };
  }

  const api = { cueRunner, find, themeOf, snapshot, tunedTheme, TUNING, take, clear, stopAt, stepped, step, stepText, mediaPath, playLength, videoLength, playFrom, runVideo, fireCue, cueLength, move, removeEntry, standbyAfter, openProject };
  if (typeof module !== "undefined") module.exports = api;
  else root.DryFlyShow = api;
})(this);
