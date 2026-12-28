# Stingers

A stinger covers the whole picture for a moment so the switcher can cut underneath. It must fully cover the screen at its middle frame, read in a glance, and get out of the way.

**Timing.** 2–2.5 s is usual. 1.5–2 s for a quick bump between segments; 3–4 s only for the top of a show, where the words matter. Snappy or smooth easing for news and sport, bouncy for playful shows, stepped for retro and pixel looks, linear almost never.

**Cover.** `bg` is what fills the screen at the cut, so it must be solid and dark or rich enough that a frame of it on air looks deliberate. `c1`–`c3` are the moving layers that arrive before it: two layers (`layers` 2, `lag` 0.1–0.15) feel finished, three feel busy, none feels cheap. Take `c1` from the show's accent, `c2` from its main colour, and `c3` as a light or neutral highlight.

**Text.** Keep `head` to 1–3 words: the show's name, "Up next", "Act two", "Breaking". `sub` is optional and short. Leave `tag` empty unless it adds something ("Live", a date). `textStyle` picks how the words sit: 0 Broadcast Newsroom for news, 8 Production for slate-like sport and events, 9 Theatre for stage, 2 Playful for kids, 3 8-Bit Nostalgia for retro, 4 Computer Science or 7 Code for tech, 10 Variety Show for entertainment.

**Building it.**
- `stripes` + `wipe` with `tilt` 15–30 and `edge` point or wave: news, sport, energy. `alt` true and `dir` top gives split doors.
- `grid` + `grow` or `flip` with `order` center or diag, `density` 0.4–0.6, `round` for soft tiles: modern, tech, playful. `hex` or `diamond` shapes add character.
- `single` + `grow` with a `star`, `circle` or `blob` iris and `outline` all: playful, theatrical reveals.
- `exit` retrace feels like a curtain going back; continue feels like moving forward.
- `texture` grain or scan only when the direction calls for it (film, VHS, retro).
- `zoom` 0.05–0.1 adds push; keep `jitter` low on air.

**Sound.** Pick the bundled sound whose name matches the mood (theatre, news, playful, game…), or "none" for a quiet show.

**Variety.** Three options should differ in layout (stripes, grid, single), motion and text style, not just colour.
