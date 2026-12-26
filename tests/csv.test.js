const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const csv = require("../js/csv.js");

test("parses simple rows with LF and CRLF endings", () => {
  assert.deepEqual(csv.parseCsv("a,b\nc,d\n"), [["a", "b"], ["c", "d"]]);
  assert.deepEqual(csv.parseCsv("a,b\r\nc,d"), [["a", "b"], ["c", "d"]]);
});

test("handles quoted commas, escaped quotes, and newlines inside quotes", () => {
  const rows = csv.parseCsv('"Rivera, Ana","She said ""thanks""","line1\nline2"\n');
  assert.deepEqual(rows, [["Rivera, Ana", 'She said "thanks"', "line1\nline2"]]);
});

test("strips a UTF-8 BOM and skips blank lines", () => {
  const rows = csv.parseCsv("\uFEFFa,b\n\n\n1,2\n");
  assert.deepEqual(rows, [["a", "b"], ["1", "2"]]);
});

test("keeps empty trailing fields", () => {
  assert.deepEqual(csv.parseCsv("a,b,\n"), [["a", "b", ""]]);
});

test("reports an unclosed quoted field", () => {
  assert.throws(() => csv.parseCsv('a,"b\n'), /not closed/);
  const result = csv.parseDonations('donor_name,donation_date\n"Ana,2026-01-01');
  assert.equal(result.records.length, 0);
  assert.match(result.errors[0], /not closed/);
});

test("maps header aliases and ignores unknown columns", () => {
  const result = csv.parseDonations("Donor Name,Date,Amount,Favorite Color\nAna,2026-01-02,25,blue\n");
  assert.deepEqual(result.errors, []);
  assert.equal(result.records[0].donor_name, "Ana");
  assert.equal(result.records[0].donation_date, "2026-01-02");
  assert.equal(result.records[0].amount, "25");
  assert.deepEqual(result.ignoredColumns, ["Favorite Color"]);
  assert.equal(result.records[0].row, 2);
});

test("reports missing required columns", () => {
  const result = csv.parseDonations("email,amount\na@example.org,10\n");
  assert.ok(result.errors.some((e) => e.includes("donor_name")));
  assert.ok(result.errors.some((e) => e.includes("donation_date")));
});

test("reports an empty file and a header-only file", () => {
  assert.deepEqual(csv.parseDonations("").errors, ["The CSV is empty."]);
  assert.match(csv.parseDonations("donor_name,donation_date,amount\n").errors[0], /no donation rows/);
});

test("flags rows with more cells than headers", () => {
  const result = csv.parseDonations("donor_name,donation_date,amount\nAna,2026-01-02,25,extra\n");
  assert.equal(result.records[0]._extraCells, 1);
});

test("sample-donations.csv parses with every expected column", () => {
  const text = fs.readFileSync(path.join(__dirname, "..", "sample-donations.csv"), "utf8");
  const result = csv.parseDonations(text);
  assert.deepEqual(result.errors, []);
  assert.equal(result.records.length, 10);
  assert.equal(result.records[0].donor_name, "Rivera, Ana");
  assert.equal(result.records[0].donor_address, "14 Oak Street, Mesa, AZ");
  assert.ok(result.records.every((r) => !r._extraCells));
});

test("writes CSV with quoting and guards against spreadsheet formulas", () => {
  const out = csv.toCsv([["a", 'b,c', 'say "hi"'], ["=SUM(A1)", "-5.00", "plain"]]);
  assert.equal(out, 'a,"b,c","say ""hi"""\r\n' + "'=SUM(A1),-5.00,plain" + '\r\n');
  const roundTrip = csv.parseCsv(out);
  assert.equal(roundTrip[0][2], 'say "hi"');
});
