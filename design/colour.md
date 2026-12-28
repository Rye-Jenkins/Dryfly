# Colour

A theme's colours live in `c`. Every colour is `#rrggbb` or `rgba(r,g,b,a)`.

| Key | What it paints | Notes |
|---|---|---|
| `main` | The main panel (name bar, headline box) | A colour, or a 2-colour array `["#0c2756","#173f86"]` for a gentle gradient |
| `mainText` | Text on `main` | |
| `alt` | The second panel (role, subtitle strip) | `"none"` for no panel |
| `altText` | Text on `alt` | |
| `accent` | Bars, tabs, rules, live dots, highlights | A 2-colour array also works for a gradient rule |
| `accentText` | Text sitting on `accent` | |
| `sub` | Secondary text on `main` (roles, labels) | |
| `stroke` | Optional border | Leave out for no border |

## From one brand colour

1. Decide the brand colour's job. Dark and serious (navy, burgundy, forest) → it is `main`. Bright and loud (red, orange, cyan, yellow) → it is `accent`.
2. If it's `main`: make the gradient pair by keeping the hue and lifting lightness about 8–12%: `#0c2756` → `#173f86`. `mainText` `#ffffff`. `alt` a near-white tinted toward the hue (`#eef2f8`), `altText` = the main colour. `sub` = the hue at high lightness and low saturation (`#c9d6ee`). `accent` = a contrasting warm or cool (red or gold against navy, gold against burgundy, cyan against charcoal).
3. If it's `accent`: `main` is a near-black or deep neutral leaning slightly toward the accent's hue (`#121212`, `#16161d`, `#1c1f24`). `alt` white or a light neutral. `sub` a mid grey around `#b0b0b8`.

## From two brand colours

The darker becomes `main`, the brighter `accent`. If both are bright, `main` becomes a deep neutral and the second colour goes to `alt` or `stroke`. Don't put two saturated colours side by side at full size.

## Ink contrast

- Every text/panel pair must reach 4.5:1; aim for 7:1. Pairs: `mainText`/`main`, `altText`/`alt`, `accentText`/`accent`, `sub`/`main`.
- Light accents (yellow, cyan, lime, gold, amber) take dark `accentText` (`#141414` or a very dark version of `main`). Dark or mid accents (red, blue, magenta) take `#ffffff`.
- Text on a gradient `main` must pass against both ends.

## Translucent panels

- Glassy or soft panels use `rgba`: dark `rgba(12,18,30,0.66)`–`rgba(10,10,12,0.9)`, light `rgba(255,255,255,0.93)`–`0.97`.
- Don't go below 0.55 alpha behind text, and test it against white and black video in your head.
- A 1 px `stroke` of `rgba(255,255,255,0.18–0.25)` gives a glass edge.
- Light translucent panels take dark ink (`#141414` or a deep brand shade), never mid greys.

## Avoiding mud on video

- No mid-tone panels (lightness 35–65%) with mid-tone text; they vanish over grey or skin-toned video. Panels are clearly dark or clearly light.
- Desaturate large areas a little; keep full saturation for the accent.
- Avoid brown-greys, olive and dusty mauve as `main` unless the brief is literally vintage.
- Keep gradients within one hue family and about 15% lightness apart. Rainbow gradients band on compressed video.
- Pure #ff0000 and #0000ff bloom; use `#d7192d`, `#e10600`, `#0057ff`, `#1769ff`.

## Colours from an attached logo or screenshot

1. Pick the 1–3 colours that cover the most area or carry the brand, ignoring anti-aliased edges, shadows and photo pixels.
2. Read them as hex, then give each a job by the steps above.
3. If a screenshot is a show already on air, copy its panel colour and accent exactly and match its ink; continuity matters more than taste.
4. Say which hex values you took and what job each one got, so the operator can correct you.
