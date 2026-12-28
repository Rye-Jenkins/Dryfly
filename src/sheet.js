// Spreadsheet data: reads a CSV or tab-separated file, and fills a graphic's text from one of its rows. Shared by the
// app, which reads the files again as they change, and the control window, which links graphics to them.
(function (root) {
  /** The text of a file, however the spreadsheet saved it: UTF-8, UTF-16 (Excel's Unicode text) or Windows (older Excel). */
  function decode(bytes) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes); // drops its byte order mark
    } catch {
      return new TextDecoder("windows-1252").decode(bytes);
    }
  }

  /** The file's cells: rows of text. Quoted cells can hold separators, quotes ("") and line breaks. */
  function cells(text, separator) {
    const rows = [[]];
    let cell = "";
    let quoted = false;
    const endCell = () => (rows.at(-1).push(cell.trim()), (cell = ""));
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (text[i + 1] === '"') (cell += '"'), i++;
        else quoted = false;
      } else if (c === '"' && !cell.trim()) (quoted = true), (cell = "");
      else if (c === separator) endCell();
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        endCell(), rows.push([]);
      } else cell += c;
    }
    endCell();
    return rows.filter((row) => row.some(Boolean));
  }

  /** A spreadsheet file as { headings, rows }: its first row names the columns. Throws a message for the operator when it can't be used. */
  function read(bytes) {
    const text = decode(bytes);
    if (text.includes("\0") || text.startsWith("PK")) throw new Error("That isn't a CSV file. In Excel, Numbers or Google Sheets, export or download the sheet as CSV.");
    const first = text.split(/[\r\n]/).find((line) => line.trim()) ?? "";
    const separator = ["\t", ";", ","].map((c) => [c, first.split(c).length]).reduce((best, one) => (one[1] > best[1] ? one : best), [",", 1])[0];
    const [headings = [], ...rows] = cells(text, separator);
    if (!rows.length) throw new Error("There are no rows in it yet. The first row names the columns; the rows under it are the data.");
    // columns are chosen by name, so each needs its own
    const names = headings.map((name, i) => name || `Column ${i + 1}`);
    return { headings: names.map((name, i) => (names.indexOf(name) === i ? name : `${name} (${i + 1})`)), rows: rows.map((row) => names.map((_, i) => row[i] ?? "")) };
  }

  // A linked graphic's "sheet": { path, row (from 0), key (that row's first cell), count (rows there were), columns: { field: heading }, auto }

  /**
   * The row a graphic uses: found by its first cell, so rows added, removed or sorted don't change who it shows. A row
   * whose first cell was corrected keeps its place, as long as no row came or went. -1 when it's gone.
   */
  function rowOf(sheet, table) {
    const { row, key, count } = sheet;
    if (table.rows[row]?.[0] === key) return row;
    const found = table.rows.findIndex((cells) => cells[0] === key);
    return found >= 0 ? found : table.rows.length === count ? row : -1;
  }

  /** Puts its row's text in a linked graphic's fields. Returns whether any changed; a row or column that's gone leaves the text there. */
  function fill(item, table) {
    const row = rowOf(item.sheet, table);
    if (row < 0) return false;
    Object.assign(item.sheet, { row, key: table.rows[row][0], count: table.rows.length });
    let changed = false;
    for (const [field, heading] of Object.entries(item.sheet.columns)) {
      const column = table.headings.indexOf(heading);
      if (column < 0) continue;
      const value = table.rows[row][column];
      if (item.fields[field] !== value) (item.fields[field] = value), (changed = true);
    }
    return changed;
  }

  /** The columns to start with: those named like the graphic's fields, or when none are, the first ones in order. */
  function match(fields, table) {
    const plain = (text) => String(text).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    const named = fields.flatMap(({ k, label }) => {
      const heading = table.headings.find((name) => [plain(k), plain(label)].includes(plain(name)));
      return heading ? [[k, heading]] : [];
    });
    return Object.fromEntries(named.length ? named : fields.slice(0, table.headings.length).map(({ k }, i) => [k, table.headings[i]]));
  }

  const api = { read, rowOf, fill, match };
  if (typeof module !== "undefined") module.exports = api;
  else root.DryFlySheet = api;
})(this);
