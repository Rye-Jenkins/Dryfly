const test = require("node:test");
const assert = require("node:assert");
const { read, rowOf, fill, match } = require("../src/sheet.js");

const table = (text) => read(Buffer.from(text));

test("reads quoted cells, line breaks, blank lines and short rows", () => {
  assert.deepEqual(table('\ufeffName,Title,\r\n"Lovelace, Ada","The ""first""\nprogrammer"\r\n\r\nGrace,Admiral,x\r\n'), {
    headings: ["Name", "Title", "Column 3"],
    rows: [["Lovelace, Ada", 'The "first"\nprogrammer', ""], ["Grace", "Admiral", "x"]],
  });
});

test("reads semicolons, tabs, repeated headings and older encodings", () => {
  assert.deepEqual(table("Name;Name\nA,B;C"), { headings: ["Name", "Name (2)"], rows: [["A,B", "C"]] });
  assert.deepEqual(read(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("Name\tTitle\nZoë\tDr", "utf16le")])).rows, [["Zoë", "Dr"]]);
  assert.deepEqual(read(Buffer.from("Name\nZo\xeb", "latin1")).rows, [["Zoë"]]);
});

test("says why a file can't be used", () => {
  assert.throws(() => table("Name,Title\n"), /no rows/);
  assert.throws(() => table("PK\x03\x04\0"), /isn't a CSV/);
});

test("a graphic keeps its row when rows are sorted, added or corrected, and its text when the row goes", () => {
  const item = { fields: { name: "", title: "x", align: "left" }, sheet: { row: 1, key: "Bob", count: 2, columns: { name: "Name", title: "Gone" } } };
  assert.equal(fill(item, table("Name\nAda\nBob")), true);
  assert.deepEqual(item.fields, { name: "Bob", title: "x", align: "left" });
  assert.equal(fill(item, table("Name\nAda\nBob")), false);
  fill(item, table("Name\nBob\nZed\nAda"));
  assert.deepEqual([item.sheet.row, item.fields.name], [0, "Bob"]);
  fill(item, table("Name\nBobby\nZed\nAda")); // corrected in place
  assert.deepEqual([item.sheet.key, item.fields.name], ["Bobby", "Bobby"]);
  assert.equal(rowOf(item.sheet, table("Name\nZed\nAda")), -1);
  fill(item, table("Name\nZed\nAda"));
  assert.equal(item.fields.name, "Bobby"); // never someone else
});

test("columns start out matched by name, else in order", () => {
  const fields = [{ k: "name", label: "Name" }, { k: "title", label: "Job title" }];
  assert.deepEqual(match(fields, table("Job Title,NAME\na,b")), { name: "NAME", title: "Job Title" });
  assert.deepEqual(match(fields, table("Speaker,Role\na,b")), { name: "Speaker", title: "Role" });
});
