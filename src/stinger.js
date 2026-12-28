// A Dryfly stinger is { look, variation, colours, head, sub, tag }: indexes into Stinger50's looks plus its text.
// This turns one into Stinger50's full settings, and works out when it covers the screen.
// Or it's a video of the operator's own, made in any motion program: { videoFile, name, duration, cut }, its length
// and the second it covers the screen, which the operator picks.
// Or Claude made it (the Claude window, src/stinger-check.js): { custom, colors, fonts, frames, name, head, sub, tag },
// Stinger50's Custom Builder look with settings, colours and fonts of its own.
(() => {
  const { THEMES, defaults, cutWindow } = Stinger50;
  // shortcut: Stinger50's Custom Builder look is left out (it needs Stinger50's builder panel); add it if it's wanted
  const LOOKS = THEMES.map((look, index) => ({ look, index })).filter(({ look }) => !look.custom);

  const CUSTOM = THEMES.findIndex((look) => look.custom);
  function settings(stinger) {
    if (stinger.custom) {
      const frames = stinger.frames || 150;
      return Object.assign(defaults(), THEMES[CUSTOM].fonts, stinger.fonts, {
        theme: CUSTOM,
        variant: 0,
        custom: stinger.custom,
        colors: { ...stinger.colors },
        frames,
        cut: Math.round(frames / 2),
        head: stinger.head ?? "",
        sub: stinger.sub ?? "",
        tag: stinger.tag ?? "",
        showTag: Boolean(stinger.tag),
        textEdited: true,
      });
    }
    const theme = THEMES[stinger.look] ? stinger.look : 0;
    const look = THEMES[theme];
    const preset = look.presets[stinger.colours] ? stinger.colours : 0;
    const p = look.presets[preset];
    return Object.assign(defaults(), look.fonts, {
      theme,
      variant: look.variants[stinger.variation] ? stinger.variation : 0,
      preset,
      colors: { bg: p.bg, c1: p.c1, c2: p.c2, c3: p.c3, text: p.text },
      head: stinger.head ?? look.sample.head,
      sub: stinger.sub ?? look.sample.sub,
      tag: stinger.tag ?? look.sample.tag,
      textEdited: true,
    });
  }

  /** Seconds from the start: how long it runs, and the middle of the frames where it covers everything (the safe cut). */
  function timing(stinger) {
    if (stinger.videoFile) return { length: stinger.duration || 0, cutAt: Math.min(stinger.cut ?? 0, stinger.duration || 0) };
    const s = settings(stinger);
    const { first, last } = cutWindow(s);
    return { length: s.frames / s.fps, cutAt: (first + last) / 2 / s.fps, cutFrame: Math.round((first + last) / 2) };
  }

  const fontSpecs = (s) => [`${s.wHead} 80px "${s.fontHead}"`, `${s.wSub} 40px "${s.fontSub}"`];
  const name = (stinger) => (stinger.videoFile || stinger.custom ? stinger.name || (stinger.videoFile ? "Video stinger" : null) : null) || stinger.head || THEMES[stinger.look]?.name || "Stinger";

  window.DryFlyStinger = { LOOKS, settings, timing, fontSpecs, name };
})();
