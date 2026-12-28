# Motion for looks

A look moves only with CSS animations. The way in plays when it's taken; the way out plays when its parent gets the class `out`. Nothing else may move.

## Timing

- **In:** 0.4–0.8 s for the whole graphic, children included. 0.6 s is a good default.
- **Out:** shorter than in: 0.25–0.5 s. Nobody waits for a graphic to leave.
- Always `animation-fill-mode: both` (the `both` keyword in the shorthand), so nothing flashes before its delay or snaps back at the end.

## Easing

| Use | Curve |
|---|---|
| Entrances (settle softly) | `cubic-bezier(0.2, 0.7, 0.2, 1)` |
| Strong entrance, news wipes | `cubic-bezier(0.7, 0, 0.2, 1)` |
| Small overshoot (slide-and-settle, pop) | `cubic-bezier(0.34, 1.4, 0.64, 1)` |
| Exits (speed away) | `cubic-bezier(0.5, 0, 0.75, 0)` |
| Fades | `ease-out` in, `ease-in` out |
| Type-on, pixel looks | `steps(n, end)` |

No `linear` movement. Overshoot only moves of 80 px or less.

## Stagger children

Panel, then accent, then name, then role: 3–4 steps, each offset 0.06–0.12 s with `animation-delay`, the last finishing by 0.8 s. Out goes all at once on the root.

## Pair in and out

The exit mirrors the entrance: a wipe in from the left wipes out to the left, a rise goes back down, a fade fades. Same direction, half the time, the exit curve. Write the exit as `.out .pfx-root { animation: ... }`, as in the recipes. Let the root carry children out; a child with its own `.out` rule must also finish under 0.5 s.

## On air

- No `infinite`, no loops, no pulsing dots, no shimmer. Once it lands it is still.
- Animate `transform`, `opacity` and `clip-path` only. Never width, height, top or left; they stutter at 59.94 fps.
- Moves stay small: 24–80 px for slides, never across the whole stage.

## Recipes

Replace `pfx` with the look's own prefix. Each one is the keyframes plus the rule that uses them.

**Wipe** (a panel revealed from left to right):

```css
.pfx-bar { animation: pfx-wipe 0.55s cubic-bezier(0.7, 0, 0.2, 1) both; }
.out .pfx-bar { animation: pfx-unwipe 0.3s cubic-bezier(0.5, 0, 0.75, 0) both; }
@keyframes pfx-wipe { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
@keyframes pfx-unwipe { from { clip-path: inset(0 0 0 0); } to { clip-path: inset(0 100% 0 0); } }
```

**Mask reveal** (text rises out of an invisible line):

```css
.pfx-line { overflow: hidden; }
.pfx-line > span { display: inline-block; animation: pfx-reveal 0.6s cubic-bezier(0.2, 0.7, 0.2, 1) 0.12s both; }
@keyframes pfx-reveal { from { transform: translateY(105%); } to { transform: translateY(0); } }
```

**Slide-and-settle** (moves in with a small overshoot):

```css
.pfx-card { animation: pfx-settle 0.7s cubic-bezier(0.34, 1.4, 0.64, 1) both; }
.out .pfx-card { animation: pfx-leave 0.3s cubic-bezier(0.5, 0, 0.75, 0) both; }
@keyframes pfx-settle { from { opacity: 0; transform: translateX(-64px); } to { opacity: 1; transform: translateX(0); } }
@keyframes pfx-leave { to { opacity: 0; transform: translateX(-64px); } }
```

**Type-on** (one line uncovered a character at a time; in a mono face each step is close to one letter, so set the step count near the expected length):

```css
.pfx-type { display: inline-block; white-space: nowrap; font-family: "IBM Plex Mono", monospace; animation: pfx-type 0.7s steps(24, end) 0.2s both; }
@keyframes pfx-type { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
```
