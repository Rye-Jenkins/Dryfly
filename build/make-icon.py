"""Draws Dryfly's icon, a Parachute Adams on the surface film, as build/icon.svg, on a macOS icon tile: Apple's
824-pixel rounded square on a 1024 canvas, transparent around it, with a soft shadow. Then make the PNG and .icns:
python3 build/make-icon.py && npx electron build/render-icon.js"""
import math, random

rnd = random.Random(7)  # fixed seed: the same icon every run

def squircle(cx=512, cy=512, half=412, n=5, steps=240):
    """The tile's outline: a superellipse, close to the continuous corners of Apple's icon shape (not a rounded rect)."""
    points = []
    for i in range(steps):
        a = i / steps * math.tau
        c, s = math.cos(a), math.sin(a)
        points.append((cx + half * math.copysign(abs(c) ** (2 / n), c), cy + half * math.copysign(abs(s) ** (2 / n), s)))
    return "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in points) + " Z"

TILE = squircle()
out = []
add = out.append

def fibre(x0, y0, x1, y1, colour, width, bend=0.0, opacity=1.0):
    """One hair-thin fibre from (x0, y0) to (x1, y1), curved slightly sideways by bend."""
    mx, my = (x0 + x1) / 2, (y0 + y1) / 2
    nx, ny = -(y1 - y0), (x1 - x0)
    length = math.hypot(nx, ny) or 1
    cx, cy = mx + nx / length * bend, my + ny / length * bend
    add(f'<path d="M{x0:.1f} {y0:.1f} Q{cx:.1f} {cy:.1f} {x1:.1f} {y1:.1f}" stroke="{colour}" stroke-width="{width:.2f}" '
        f'stroke-opacity="{opacity:.2f}" fill="none" stroke-linecap="round"/>')

add('''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <!-- Dryfly app icon: a Parachute Adams riding the surface film. Made by make-icon.py; edit that, not this. -->
  <defs>
    <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#34556a"/><stop offset="0.6" stop-color="#1a2f3c"/><stop offset="0.62" stop-color="#13232e"/><stop offset="1" stop-color="#0a141b"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.52" cy="0.42" r="0.5">
      <stop offset="0" stop-color="#9fc3d6" stop-opacity="0.32"/><stop offset="1" stop-color="#9fc3d6" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="steel" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e4e9ee"/><stop offset="0.5" stop-color="#8d98a3"/><stop offset="1" stop-color="#4b5560"/>
    </linearGradient>
    <linearGradient id="body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#a7a49d"/><stop offset="0.55" stop-color="#77746e"/><stop offset="1" stop-color="#4c4a46"/>
    </linearGradient>
    <linearGradient id="post" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#d9d5cc"/><stop offset="0.45" stop-color="#ffffff"/><stop offset="1" stop-color="#cfcac0"/>
    </linearGradient>
    <clipPath id="tile"><path d="''' + TILE + '''"/></clipPath>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="#000" flood-opacity="0.32"/>
    </filter>
    <linearGradient id="rim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.22"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.04"/><stop offset="1" stop-color="#fff" stop-opacity="0.08"/>
    </linearGradient>
  </defs>
  <path d="''' + TILE + '''" fill="#0a141b" filter="url(#shadow)"/>
  <g clip-path="url(#tile)">
    <rect x="100" y="100" width="824" height="824" fill="url(#water)"/>
    <rect x="100" y="100" width="824" height="824" fill="url(#glow)"/>''')

FILM = 610  # the water's surface

# The surface film, and soft rings where the hackle tips and tail press into it
add(f'<path d="M100 {FILM} H924" stroke="#b9d4e2" stroke-opacity="0.28" stroke-width="2.5"/>')
for cx, rx in [(300, 120), (560, 210)]:
    add(f'<ellipse cx="{cx}" cy="{FILM + 4}" rx="{rx}" ry="14" fill="none" stroke="#b9d4e2" stroke-opacity="0.12" stroke-width="3"/>')

add(f'<g transform="translate(484 {FILM}) scale(1.14) translate(-478 -{FILM - 30})">')
# Hook under the film: the bend and point hang below the tail, with a barb
add(f'<path d="M640 {FILM - 8} H392 C330 {FILM - 8} 306 {FILM + 46} 330 {FILM + 92} C350 {FILM + 128} 404 {FILM + 128} 424 {FILM + 92}" '
    'fill="none" stroke="url(#steel)" stroke-width="10" stroke-linecap="round"/>')
add(f'<path d="M424 {FILM + 92} L410 {FILM + 84}" stroke="#8d98a3" stroke-width="5" stroke-linecap="round"/>')
add(f'<ellipse cx="{FILM + 32}" cy="{FILM - 2}" rx="0" ry="0"/>')
# Reflection of the fly, broken by the film
add(f'<ellipse cx="500" cy="{FILM + 36}" rx="230" ry="16" fill="#c7d9e3" opacity="0.06"/>')

# Tail: a fan of brown and grizzly fibres
for i in range(26):
    angle = math.radians(rnd.uniform(-20, 14))
    length = rnd.uniform(150, 205)
    x0, y0 = 392, FILM - 22
    colour = rnd.choice(["#8a6440", "#a57d55", "#d8cfc2", "#e9e3d8", "#6e4f35"])
    fibre(x0, y0, x0 - math.cos(angle) * length, y0 - math.sin(angle) * length, colour, rnd.uniform(1.2, 2.2), rnd.uniform(-8, 8), 0.9)

# Body: tapered grey muskrat dubbing, fuzzy at the edges
add(f'<path d="M388 {FILM - 24} C440 {FILM - 58} 560 {FILM - 66} 628 {FILM - 44} C648 {FILM - 36} 648 {FILM - 6} 628 {FILM + 2} '
    f'C560 {FILM + 14} 440 {FILM + 8} 388 {FILM - 10} Z" fill="url(#body)"/>')
for i in range(260):
    t = rnd.random()
    x = 392 + t * 240
    half = 8 + math.sin(t * math.pi) * 26 + t * 6
    y = FILM - 26 + rnd.choice([-1, 1]) * half * rnd.uniform(0.75, 1.05) + 6
    a = rnd.uniform(0, math.tau)
    l = rnd.uniform(4, 11)
    fibre(x, y, x + math.cos(a) * l, y + math.sin(a) * l, rnd.choice(["#b3b0a9", "#8f8c86", "#65625d"]), 1.2, 0, 0.7)
# Ribbing of thread across the body
for x in [440, 480, 520, 560, 596]:
    fibre(x, FILM - 52, x + 10, FILM + 6, "#3d3a36", 1.6, 4, 0.35)

POST_X, HACKLE_Y = 556, FILM - 92  # parachute hackle is wound at the base of the post, just above the body

def hackle(front):
    """Brown and grizzly hackle wound flat around the post. Back fibres go behind the post, front ones in front."""
    for i in range(300):
        a = rnd.uniform(0, math.tau)
        if (math.sin(a) > 0) != front:
            continue
        length = rnd.uniform(120, 175)
        x1 = POST_X + math.cos(a) * length
        y1 = HACKLE_Y + math.sin(a) * length * 0.24
        colour = rnd.choice(["#7a5634", "#93693f", "#5f4128", "#d9d1c4", "#efe9df", "#b39b7f"])
        fibre(POST_X, HACKLE_Y, x1, y1, colour, rnd.uniform(1.1, 2.0), rnd.uniform(-5, 5), 0.92)
        if colour in ("#d9d1c4", "#efe9df"):  # grizzly barring: dark bands across the light fibres
            for k in (0.45, 0.7):
                bx, by = POST_X + (x1 - POST_X) * k, HACKLE_Y + (y1 - HACKLE_Y) * k
                fibre(bx - 2, by - 1, bx + 2, by + 1, "#3a3027", 2.2, 0, 0.7)

hackle(front=False)

# Post: a bundle of white calf hair standing up from the body, splayed at the tip
# Post: a tuft of white calf hair tied in narrow and flaring a little toward the top
add(f'<path d="M546 {FILM - 50} C540 470 528 400 522 330 C540 318 574 318 592 330 C586 400 574 470 568 {FILM - 50} Z" fill="url(#post)" opacity="0.85"/>')
for i in range(150):
    t = rnd.random()
    x0 = 546 + t * 22
    x1 = 516 + t * 80 + rnd.uniform(-8, 8)
    top = rnd.uniform(300, 335) - math.sin(t * math.pi) * 14
    fibre(x0, FILM - 56, x1, top, rnd.choice(["#ffffff", "#f6f3ee", "#e3dfd6", "#cfcac1"]), rnd.uniform(0.9, 1.7), rnd.uniform(-6, 6), 0.85)

hackle(front=True)
# Thread wraps where the hackle meets the post
add(f'<ellipse cx="{POST_X + 1}" cy="{HACKLE_Y}" rx="20" ry="7" fill="#3a2f24" opacity="0.9"/>')

# Head: black thread, then the hook eye
add(f'<ellipse cx="646" cy="{FILM - 20}" rx="16" ry="14" fill="#1b1916"/>')
add(f'<circle cx="672" cy="{FILM - 20}" r="11" fill="none" stroke="url(#steel)" stroke-width="7"/>')

add('</g></g>')
# A faint light edge, as on Apple's own icons, instead of a hard border
add(f'<path d="{TILE}" fill="none" stroke="url(#rim)" stroke-width="3"/>')
add('</svg>')
open(__file__.replace("make-icon.py", "icon.svg"), "w").write("\n".join(out))
