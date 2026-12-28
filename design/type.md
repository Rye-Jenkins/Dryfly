# Type

Use only these local fonts, named exactly, in quotes. A theme's fonts are `f: { d, dw, b, bw, up, ds }`: display family and weight, body family and weight, uppercase display, and display scale.

## Fonts by voice

- **News**: Barlow Condensed, Barlow Semi Condensed, Barlow, Oswald, Roboto Condensed, Libre Franklin, Source Sans 3, Archivo, Overpass.
- **Editorial**: Playfair Display, Libre Baskerville, EB Garamond, STIX Two Text, Zilla Slab, Source Sans 3, Lato.
- **Elegant**: Cormorant Garamond, Cinzel, Playfair Display, Jost, Limelight.
- **Clean / corporate**: IBM Plex Sans, Manrope, Figtree, Sora, Lexend, Montserrat, Lato, Jost.
- **Playful**: Fredoka, Nunito, Quicksand, Baloo 2, Lilita One, Bangers, Comic Neue, Kalam, Patrick Hand, Dongle, Righteous, Shrikhand.
- **Technical**: IBM Plex Mono, JetBrains Mono, Fira Code, Space Mono, Share Tech Mono, Courier Prime, Exo 2, Orbitron, Rajdhani.
- **Display / poster**: Anton, Bebas Neue, Archivo Black, Teko, Russo One, Black Ops One, Bungee, Abril Fatface, Monoton, Rye.
- **Retro / pixel**: Press Start 2P, VT323, Silkscreen.

Poster, pixel and decorative faces ship only 400, so use `dw: 400` (Silkscreen also has 700). Others ship only some weights; use those in the table or these: Cormorant Garamond 600, Teko 600, Barlow Semi Condensed 600, Kalam 700, Libre Franklin 400, Nunito 700/800, Manrope 500/800, Archivo 600/700, Source Sans 3 400/600, IBM Plex Sans 400/600, Jost 400/500, Quicksand 500/700, Rajdhani 600/700, Roboto Condensed 400/700.

## Pairings that work

| Display (`d`, `dw`) | Body (`b`, `bw`) | `up` | `ds` | For |
|---|---|---|---|---|
| Barlow Condensed 700 | Barlow 500 | true | 1.0 | Straight news |
| Oswald 600 | Source Sans 3 600 | true | 1.0 | Results, elections |
| Anton 400 | Archivo 600 | true | 0.92 | Breaking, urgent |
| Bebas Neue 400 | Barlow Semi Condensed 600 | true | 1.1 | Sports, scores |
| Playfair Display 700 | Source Sans 3 400 | false | 1.0 | Documentary, interviews |
| Cormorant Garamond 600 | Jost 400 | false | 1.12 | Gala, awards, arts |
| Cinzel 700 | Lato 400 | true | 0.88 | Theatre, ceremony |
| Manrope 800 | Manrope 500 | false | 0.95 | Tech keynote |
| IBM Plex Sans 600 | IBM Plex Sans 400 | false | 0.92 | Corporate, conference |
| Space Mono 700 | IBM Plex Sans 400 | true | 0.8 | Data, engineering |
| Fredoka 600 | Nunito 700 | false | 1.0 | Kids, community, friendly |
| Libre Baskerville 700 | Libre Franklin 400 | false | 0.9 | Newspaper, literary |

## Rules

- **Uppercase (`up: true`)** for condensed sans and poster faces (Barlow Condensed, Oswald, Anton, Bebas Neue, Teko, Cinzel). `up: false` for other serifs, rounded faces, handwriting, and names over about 24 characters.
- **Display scale (`ds`, 0.7–1.2)**: condensed faces 1.05–1.2 (Teko, Bebas Neue); wide faces 0.7–0.9 (Bungee, Orbitron, Space Mono, Press Start 2P, Cinzel, Archivo Black). Default 1.
- **Weights:** display 600–800, body 400–600; 200 apart within one family.
- **Contrast of voice:** pair a condensed display with a normal-width body, a serif display with a sans body, a mono with a plain sans.
- **One or two families** per graphic; one family, varied in weight, suits corporate looks.
- **Changing numbers** (clocks, scores): a mono, so digits don't jitter.
- Handwriting (Kalam, Patrick Hand) and decoration (Monoton, Rye, Shrikhand, Bangers) are display only, never body, and never below 44 px.
