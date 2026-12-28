// Fonts a presentation links from the internet (a Google Fonts stylesheet, say). A deck on air may load nothing from
// outside its own folder, so Dryfly offers to download them once, with the operator's say-so, into its fonts folder,
// and serves them to the deck as if they were in its build: the deck's index.html is sent with the link pointing there.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const LINK = /<link\b[^>]*\bhref="(https:\/\/[^"]+)"[^>]*>/gi;
const SERVED = "__dryfly-fonts"; // the folder name they're served under, beside the deck's own files

/** Stylesheets the deck's index.html links from the internet, each with the font families it names when it can tell. */
function webFonts(html) {
  return [...html.matchAll(LINK)].filter(([tag]) => /rel="stylesheet"/i.test(tag)).map(([, href]) => {
    const url = href.replace(/&amp;/g, "&");
    const families = new URL(url).searchParams.getAll("family").map((family) => family.split(":")[0].replace(/\+/g, " "));
    return { url, families };
  });
}

/** The folder a stylesheet's download goes in, named from its address. */
const cacheName = (url) => crypto.createHash("sha256").update(url).digest("hex").slice(0, 16);

/** The stylesheet with each font file it loads renamed to a local file: { css, files: [{ url, name }] }. */
function localize(css) {
  const files = [];
  const local = css.replace(/url\((['"]?)(https:\/\/[^'")]+)\1\)/g, (match, _quote, url) => {
    const ext = /\.(woff2|woff|ttf|otf)$/i.exec(new URL(url).pathname)?.[1].toLowerCase();
    if (!ext) return match; // not a font file: left as it is, and the deck's rules keep it from loading
    const name = `${files.length}.${ext}`;
    files.push({ url, name });
    return `url(${name})`;
  });
  return { css: local, files };
}

/** Downloads a stylesheet and its fonts into dir/<cacheName>/, with font.css written last, so it's there only when all of it is. */
async function download(url, dir) {
  // A current browser's name, so Google Fonts sends WOFF2 rather than older formats
  const headers = { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36" };
  const get = async (address) => {
    const response = await fetch(address, { headers });
    if (!response.ok) throw new Error(`${new URL(address).host} answered ${response.status}`);
    return response;
  };
  const { css, files } = localize(await (await get(url)).text());
  const folder = path.join(dir, cacheName(url));
  fs.mkdirSync(folder, { recursive: true });
  for (const file of files) fs.writeFileSync(path.join(folder, file.name), Buffer.from(await (await get(file.url)).arrayBuffer()));
  fs.writeFileSync(path.join(folder, "font.css"), css);
}

const downloaded = (url, dir) => fs.existsSync(path.join(dir, cacheName(url), "font.css"));

/** The deck's index.html with each downloaded stylesheet linked from Dryfly's copy instead of the internet. */
function rewrite(html, dir) {
  return html.replace(LINK, (tag, href) => {
    const url = href.replace(/&amp;/g, "&");
    return downloaded(url, dir) ? tag.replace(href, `./${SERVED}/${cacheName(url)}/font.css`) : tag;
  });
}

/**
 * The built deck to link when the operator picks an index.html: a Vite deck's source page is easy to pick by mistake,
 * so the build beside it (dist/index.html) is used instead. { file } to link, or { error } when it isn't built yet.
 */
function builtDeck(from) {
  const built = path.join(path.dirname(from), "dist", "index.html");
  const file = fs.existsSync(built) ? built : from;
  let html = "";
  try {
    html = fs.readFileSync(file, "utf8");
  } catch {}
  // An unbuilt page loads its code straight from src/ (src="/src/main.ts"), which only a development server can run
  if (/<script[^>]*src="\/?src\//i.test(html)) return { error: `${path.basename(path.dirname(from))} isn't built yet. In its folder, run npm run build, then add its dist/index.html.` };
  return { file };
}

module.exports = { SERVED, builtDeck, webFonts, cacheName, localize, download, downloaded, rewrite };
