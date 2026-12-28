# Graphics that read on air

Everything is keyed over live video and seen once, at a distance. Design for a glance.

## The stage

- The stage is 1920 × 1080 px, 59.94 frames a second. Work in px only; no vw, vh, % of the screen, or rem.
- Keep every pixel of text and panel inside the safe area: 96 px from each edge, so the usable box is x 96–1824, y 96–984. Shadows and glows may spill a little past it; text may not.
- The background is transparent. Draw only the graphic: no full-screen fills, no backdrop, no vignette. Anything not drawn is the program video.
- One graphic, one job. A lower third is a name and a role, not a paragraph.

## Text size

| Use | Minimum | Good |
|---|---|---|
| Body, role, caption | 28 px | 30–36 px |
| Names, key lines | 44 px | 48–64 px |
| Headlines, full-screen titles | 72 px | 80–140 px |
| Small labels (LIVE, a time) | 22 px, bold, uppercase | 24–26 px |

- Line height 1.05–1.2 for display, 1.2–1.35 for body.
- At most two lines of display text and two of body text in a lower third. Over 40 characters on one line, shrink the box's text, not below the minimums, or cut words.
- Weights under 400 shimmer on interlaced and compressed video. Use 400+ for body, 600+ for display. No hairline strokes under 2 px.
- Tracking: uppercase gets +0.02 to +0.08 em; mixed case 0 to −0.01 em.

## Contrast over busy video

- Put text on a panel, not on the picture. A panel at 0.55 opacity or more behind light text is the floor; 0.8+ is safe.
- Ink against its own panel needs at least 4.5:1 contrast, aim for 7:1.
- Text with no panel (titles over a dark scene) needs a shadow: `text-shadow: 0 2px 12px rgba(0,0,0,0.6)`.
- Keep pure #ffffff text off pure #ffffff-ish panels and avoid #000000 panels at full opacity over bright video; they punch a hole. Near-black (#101216) and near-white (#f4f5f7) sit better.
- Saturated reds and blues at full strength bloom on air. Keep large areas below about 85% saturation; save the loud colour for a bar or rule.

## The lower third

- Position: left edge at 96 px (or 150 px to match the engine), bottom of the box at 96–140 px from the stage bottom, so it sits around y 840–984.
- Width: 520–1100 px, hugging its text with 28–44 px of side padding. Never full width.
- Height: 110–190 px for name plus role. Name about 1.6–1.9 × the role's size.
- One accent element (a 6–12 px bar, a tab, a rule) is enough. Two accents compete.
- Right-hand or centred lower thirds are fine for a second speaker; mirror the padding.

## Calm under a presenter

- Cover no faces: keep lower thirds in the bottom 25% and bugs in a corner.
- No motion once it has landed: no pulsing, shimmer, scrolling backgrounds or looping glints. A ticker is the only thing that keeps moving.
- Entrances finish in under 1 second and exits faster.
- Shadows soft and short (`0 12px 40px rgba(0,0,0,0.35)`), never coloured neon unless the brief asks for it.
