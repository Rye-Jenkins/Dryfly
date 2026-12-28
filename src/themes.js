// The show's own themes: Overlay50 themes the operator copied and changed. They live in show.themes, so they save with
// the project. The control window puts them in the engine's lists under "Your themes"; a graphic on air carries its
// own copy of one (show.js snapshot), so changing a theme waits for Update like any other edit.
(function (root) {
  const CATEGORY = "mine";
  const clone = (value) => JSON.parse(JSON.stringify(value));

  /** Puts the show's own themes into the engine's lists, replacing the ones put there before. */
  function register(LTE, themes = []) {
    for (const id of LTE.CATS[CATEGORY] ?? []) delete LTE.THEMES[id];
    delete LTE.CATS[CATEGORY];
    if (!themes.length) return;
    LTE.CATS[CATEGORY] = themes.map((theme) => theme.id);
    for (const theme of themes) LTE.THEMES[theme.id] = { ...theme, cat: CATEGORY, pals: [{ n: theme.name }] };
  }

  /** A new theme of the show's own: a copy of a theme in one of its colour schemes. */
  function copy(LTE, from, palette, id) {
    const { pals, cat, ...base } = clone(LTE.THEMES[from]);
    const origin = base.from ?? from; // always a built-in theme, to fall back on if this one is removed
    return { ...base, id, from: origin, name: `${base.name} copy`, note: `Your own, from ${LTE.THEMES[origin]?.name ?? base.name}`, c: clone(LTE.palColors(from, palette)) };
  }

  /** Takes a theme out of the show; graphics that used it, and the show theme, go back to the theme it came from. */
  function remove(show, id) {
    const theme = show.themes.find((entry) => entry.id === id);
    if (!theme) return;
    show.themes = show.themes.filter((entry) => entry.id !== id);
    for (const item of show.cart) if (item.theme === id) Object.assign(item, { theme: theme.from, palette: 0 });
    if (show.theme.theme === id) show.theme = { theme: theme.from, palette: 0 };
  }

  const api = { register, copy, remove };
  if (typeof module !== "undefined") module.exports = api;
  else root.DryFlyThemes = api;
})(this);
