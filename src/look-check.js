// Checks a look Claude wrote before it can be saved: it goes to air, so it must be one graphic that runs no code and
// loads nothing from outside. Returns { html } when it passes, or { error } in plain words.

const VOID = new Set(["area", "br", "col", "hr", "img", "wbr"]);
const RULES = [
  [/<\s*(script|iframe|frame|object|embed|link|meta|base|form|portal)\b/i, (m) => `it has a <${m[1].toLowerCase()}> tag, which a look can't use.`],
  [/\son[a-z]+\s*=/i, () => "it tries to run code (an on… attribute)."],
  [/javascript:/i, () => "it tries to run code (a javascript: link)."],
  [/@import/i, () => "its CSS loads another file (@import)."],
  [/\burl\(\s*(?!['"]?data:)/i, () => "it loads a file (a CSS url() that isn't built in)."],
  [/\s(?:src|srcset|href|xlink:href|poster|action|background)\s*=\s*(?!["']?data:image\/)/i, () => "it loads a file from a link."],
  [/\b[a-z][\w+.-]*:\/\/|(?:^|[\s"'(=])\/\/\w/i, () => "it has a web address in it, and nothing on air may load from the internet."],
];

function checkLook(reply) {
  const fenced = /```[\w-]*\s*\n([\s\S]*?)```/.exec(reply);
  const html = (fenced ? fenced[1] : String(reply)).trim();
  if (!html) return { error: "Claude didn't send back a graphic." };
  if (html.length > 100000) return { error: "it's far too big for one graphic." };
  for (const [pattern, say] of RULES) {
    const match = pattern.exec(html);
    if (match) return { error: say(match) };
  }
  // One root element after any <style> blocks and comments: that element is what plays in and out
  const body = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, "");
  let depth = 0;
  let roots = 0;
  for (const [, closing, tag, selfClosing, text] of body.matchAll(/<(\/?)([a-zA-Z][\w-]*)(?:"[^"]*"|'[^']*'|[^'">])*?(\/?)>|([^<]+)/g)) {
    if (text !== undefined) {
      if (depth === 0 && text.trim()) return { error: "it has text outside its one main element." };
    } else if (closing) {
      if (--depth < 0) return { error: "its tags don't match up." };
    } else {
      if (depth === 0) roots++;
      if (!selfClosing && !VOID.has(tag.toLowerCase())) depth++;
    }
  }
  if (depth !== 0) return { error: "its tags don't match up." };
  if (roots !== 1) return { error: `it needs to be one main element, and it has ${roots}.` };
  return { html: `${html}\n` };
}

module.exports = { checkLook };
