// Custom positions for Overlay50 graphics: a named X and Y the operator saves in the show (show.positions) and picks
// beside Left, Center and Right. X is the graphic's left edge and Y its bottom edge, in program pixels from the top left.
// The engine can't be told where to draw, so a graphic at a custom position is drawn as Left and the canvas moved.
(function (root) {
  const W = 1920;
  const M = 150; // Overlay50's side margin (M in overlay50-engine.js); bugs use 96
  const BASE = 952; // the line the lower graphics sit on (BASE)

  /** Where a type draws when set to Left: its left edge and bottom, worked out from each type's draw in the engine. */
  function home(type, fields, gap) {
    if (type === "lower") return { x: M, y: fields.title ? BASE : BASE - 54 - gap }; // no title line: the name bar's bottom
    if (type === "location") return { x: M, y: BASE - 24 };
    if (type === "live") return { x: 96, y: 64 + 54 };
    if (type === "clock") return { x: 96, y: 60 + 74 + (fields.label || fields.date !== "hide" ? gap + 40 : 0) };
    return { x: M, y: BASE }; // quote, social, upnext
  }

  /**
   * A graphic's config ready to draw, how far to move the canvas for it, and the point (x, y) its Size grows from:
   * the edge its position pins it to. Graphics set to Left, Center, Right or a removed position come back as they are.
   */
  function place(cfg, positions, gap = 0) {
    const position = (positions ?? []).find((entry) => entry.id === cfg.fields?.align);
    if (position) {
      const fields = { ...cfg.fields, align: "left" };
      const at = home(cfg.type, fields, gap);
      return { cfg: { ...cfg, fields }, dx: position.x - at.x, dy: position.y - at.y, x: position.x, y: position.y };
    }
    const align = cfg.fields?.align;
    const at = home(cfg.type, cfg.fields ?? {}, gap);
    const x = align === "left" ? at.x : align === "right" ? W - at.x : W / 2; // no Position (banner, ticker): the middle
    const y = cfg.type === "live" ? 64 : cfg.type === "clock" ? 60 : at.y; // the corner bugs hang from the top
    return { cfg, dx: 0, dy: 0, x, y };
  }

  /** Where a look grows from when resized: the side of the stage its box is nearest, or its middle. */
  function pin({ x, y, width, height }) {
    const middle = x + width / 2;
    return {
      x: middle < W / 3 ? x : middle > (W * 2) / 3 ? x + width : middle,
      y: y + height / 2 < 540 ? y : y + height,
    };
  }

  /**
   * Where an image graphic sits, at its own size: Full fills the program's width from the top left; Left, Center and
   * Right sit on the lower graphics' line, like Overlay50's; a custom position is its left edge and bottom.
   */
  function imageBox(align, width, height, positions) {
    if (align === "full") return { x: 0, y: 0, width: W, height: (W * height) / width };
    const custom = (positions ?? []).find((entry) => entry.id === align);
    const x = custom ? custom.x : align === "left" ? M : align === "right" ? W - M - width : (W - width) / 2;
    return { x, y: (custom ? custom.y : BASE) - height, width, height };
  }

  /**
   * How far off a box starts to slide in from the side of the program it sits nearest, once its Scale (from its pin)
   * and X have placed it: in the box's own pixels, since it slides inside its scaled holder.
   */
  function slideFrom(box, { size, x = 0 } = {}) {
    const scale = (size || 100) / 100;
    const at = pin(box).x;
    const left = at + (box.x - at) * scale + x;
    const width = box.width * scale;
    return (left + width / 2 < W / 2 ? -(left + width) : W - left) / scale;
  }

  const api = { home, place, pin, imageBox, slideFrom };
  if (typeof module !== "undefined") module.exports = api;
  else root.DryFlyPlace = api;
})(this);
