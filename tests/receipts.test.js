const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const csv = require("../js/csv.js");
const R = require("../js/receipts.js");

const org = { name: "Sample Community Pantry", prefix: "R" };

function gift(overrides) {
  const base = {
    donor_name: "Jordan Hale",
    donation_date: "2026-02-03",
    gift_type: "check",
    amount: "100"
  };
  const v = R.validateDonation(Object.assign(base, overrides || {}));
  assert.ok(v.ok, v.errors.join(" "));
  return v.gift;
}

function texts(statements) {
  return statements.map((s) => s.text || "").join("\n");
}

test("money parsing and formatting", () => {
  assert.equal(R.parseMoney("$1,250.50"), 125050);
  assert.equal(R.parseMoney("25"), 2500);
  assert.equal(R.parseMoney(".5"), 50);
  assert.equal(R.parseMoney(""), null);
  assert.ok(Number.isNaN(R.parseMoney("12.345")));
  assert.ok(Number.isNaN(R.parseMoney("-5")));
  assert.ok(Number.isNaN(R.parseMoney("abc")));
  assert.equal(R.formatMoney(125050), "$1,250.50");
  assert.equal(R.formatMoney(5), "$0.05");
  assert.equal(R.formatMoney(100000000), "$1,000,000.00");
});

test("date parsing accepts ISO and US formats and rejects impossible dates", () => {
  assert.equal(R.parseDate("2026-02-03").iso, "2026-02-03");
  assert.equal(R.parseDate("2/3/2026").iso, "2026-02-03");
  assert.equal(R.parseDate("02-03-2026").iso, "2026-02-03");
  assert.equal(R.parseDate("2024-02-29").iso, "2024-02-29");
  assert.equal(R.parseDate("2026-02-29"), null);
  assert.equal(R.parseDate("2026-13-01"), null);
  assert.equal(R.parseDate("March 3"), null);
  assert.equal(R.formatDate("2026-02-03"), "February 3, 2026");
});

test("gift type classification", () => {
  assert.equal(R.classifyGiftType("Check").kind, "cash");
  assert.equal(R.classifyGiftType("credit card").label, "Card");
  assert.equal(R.classifyGiftType("Non-Cash").kind, "noncash");
  assert.equal(R.classifyGiftType("in-kind").kind, "noncash");
  assert.equal(R.classifyGiftType("barter"), null);
});

test("validation catches missing and invalid fields", () => {
  assert.match(R.validateDonation({ donation_date: "2026-01-01", amount: "5" }).errors.join(" "), /Donor name is required/);
  assert.match(R.validateDonation({ donor_name: "A", amount: "5" }).errors.join(" "), /date is required/);
  assert.match(R.validateDonation({ donor_name: "A", donation_date: "2026-02-30", amount: "5" }).errors.join(" "), /not a valid date/);
  assert.match(R.validateDonation({ donor_name: "A", donation_date: "2026-01-01" }).errors.join(" "), /Amount is required/);
  assert.match(R.validateDonation({ donor_name: "A", donation_date: "2026-01-01", amount: "0" }).errors.join(" "), /greater than zero/);
  assert.match(R.validateDonation({ donor_name: "A", donation_date: "2026-01-01", amount: "ten" }).errors.join(" "), /not a valid dollar amount/);
  assert.match(R.validateDonation({ donor_name: "A", donation_date: "2026-01-01", gift_type: "noncash" }).errors.join(" "), /description of the donated property is required/);
  assert.match(R.validateDonation({ donor_name: "A", donation_date: "2026-01-01", gift_type: "wire-pigeon", amount: "5" }).errors.join(" "), /not recognized/);
});

test("a blank gift type with only a description is treated as non-cash", () => {
  const g = gift({ gift_type: "", amount: "", description: "Box of books" });
  assert.equal(g.kind, "noncash");
});

test("gifts under $250 state that no goods or services were provided, without the $250 acknowledgment line", () => {
  const s = R.giftStatements(gift({ amount: "249.99" }));
  assert.ok(texts(s).includes(R.NO_GOODS));
  assert.ok(!texts(s).includes("$250 or more"));
});

test("gifts of exactly $250 include the written acknowledgment wording", () => {
  const s = R.giftStatements(gift({ amount: "250" }));
  assert.ok(texts(s).includes("written acknowledgment is provided for a contribution of $250 or more"));
  assert.ok(texts(s).includes(R.NO_GOODS));
  assert.ok(texts(R.giftStatements(gift({ amount: "250.00" }))).includes("$250 or more"));
});

test("quid pro quo over $75 shows disclosure wording and deductible math", () => {
  const g = gift({ amount: "150", goods_services_description: "Spring banquet dinner", goods_services_fmv: "45" });
  const s = R.giftStatements(g);
  const all = texts(s);
  assert.ok(all.includes("Disclosure statement"));
  assert.ok(all.includes("Spring banquet dinner"));
  assert.ok(!all.includes(R.NO_GOODS));
  const figures = s.find((x) => x.figures).figures;
  assert.deepEqual(figures, [
    ["Total payment", "$150.00"],
    ["Good faith estimate of goods or services provided", "$45.00"],
    ["Deductible contribution (payment minus estimate)", "$105.00"]
  ]);
  assert.equal(R.deductibleCents(g), 10500);
});

test("quid pro quo of $75 or less shows figures but notes the disclosure threshold", () => {
  const s = R.giftStatements(gift({ amount: "60", goods_services_description: "Coffee mug", goods_services_fmv: "8" }));
  assert.ok(!texts(s).includes("Disclosure statement"));
  assert.ok(texts(s).includes("more than $75"));
  const figures = s.find((x) => x.figures).figures;
  assert.equal(figures[2][1], "$52.00");
  // Exactly $75 is not "more than $75".
  const at75 = R.giftStatements(gift({ amount: "75", goods_services_fmv: "10" }));
  assert.ok(!texts(at75).includes("Disclosure statement"));
  const over75 = R.giftStatements(gift({ amount: "75.01", goods_services_fmv: "10" }));
  assert.ok(texts(over75).includes("Disclosure statement"));
});

test("quid pro quo cents math avoids floating point errors", () => {
  const g = gift({ amount: "100.10", goods_services_fmv: "0.20" });
  assert.equal(R.deductibleCents(g), 9990);
});

test("goods or services worth more than the payment is an error", () => {
  const v = R.validateDonation({ donor_name: "A", donation_date: "2026-01-01", amount: "20", goods_services_fmv: "25" });
  assert.equal(v.ok, false);
  assert.match(v.errors.join(" "), /more than the amount paid/);
});

test("when goods or services equal the payment, the deductible amount is zero", () => {
  const g = gift({ amount: "100", goods_services_fmv: "100" });
  assert.equal(R.deductibleCents(g), 0);
});

test("intangible religious benefits use the religious-benefits statement", () => {
  const g = gift({ amount: "500", intangible_religious_benefits: "yes" });
  const all = texts(R.giftStatements(g));
  assert.ok(all.includes(R.RELIGIOUS));
  assert.ok(!all.includes(R.NO_GOODS));
});

test("non-cash gifts are described without a value and carry the Form 8283 reminder", () => {
  const v = R.validateDonation({
    donor_name: "Priya Shah",
    donation_date: "2026-04-02",
    gift_type: "noncash",
    amount: "300",
    description: "Two boxes of canned food"
  });
  assert.ok(v.ok);
  assert.equal(v.gift.amountCents, null);
  assert.ok(v.warnings.some((w) => /Amount ignored/.test(w)));
  const all = texts(R.giftStatements(v.gift));
  assert.ok(all.includes("does not state its value"));
  assert.ok(all.includes("Form 8283"));
  assert.ok(all.includes(R.NO_GOODS));
  assert.ok(!all.includes("$300"));
  const receipt = R.singleReceipt(v.gift, org, "2026-04-03");
  assert.equal(receipt.title, "Donation Receipt: Non-Cash Gift");
});

test("non-cash gift given in return for goods describes the benefit without valuing the property", () => {
  const g = gift({ gift_type: "noncash", amount: "", description: "Handmade quilt", goods_services_description: "thank-you basket", goods_services_fmv: "20" });
  const all = texts(R.giftStatements(g));
  assert.ok(all.includes("thank-you basket"));
  assert.ok(all.includes("$20.00"));
  assert.equal(R.deductibleCents(g), null);
});

test("automatic receipt numbers follow date order, keep existing numbers, and skip collisions", () => {
  const gifts = [
    gift({ donation_date: "2026-03-01" }),
    gift({ donation_date: "2026-01-01", receipt_number: "R-2026-0001" }),
    gift({ donation_date: "2026-02-01" }),
    gift({ donation_date: "2025-12-31" })
  ];
  const numbered = R.assignReceiptNumbers(gifts, "R");
  assert.equal(numbered[1].receiptNumber, "R-2026-0001");
  assert.equal(numbered[2].receiptNumber, "R-2026-0002");
  assert.equal(numbered[0].receiptNumber, "R-2026-0003");
  assert.equal(numbered[3].receiptNumber, "R-2025-0001");
});

function sampleGifts() {
  const text = fs.readFileSync(path.join(__dirname, "..", "sample-donations.csv"), "utf8");
  const parsed = csv.parseDonations(text);
  const gifts = parsed.records.map((r) => R.validateDonation(r)).filter((v) => v.ok).map((v) => v.gift);
  return R.assignReceiptNumbers(gifts, "R");
}

test("year-end grouping combines a donor's gifts, including rows missing an email", () => {
  const groups = R.groupForYearEnd(sampleGifts());
  const jordan = groups.filter((g) => g.donorName === "Jordan Hale");
  assert.equal(jordan.length, 1);
  assert.equal(jordan[0].gifts.length, 3);
  assert.equal(jordan[0].donorEmail, "jordan.hale@example.org");
  assert.deepEqual(jordan[0].gifts.map((g) => g.date), ["2026-02-03", "2026-06-18", "2026-11-20"]);
  assert.equal(groups.length, 8);
});

test("year-end grouping keeps donors with the same name but different emails apart, and separates years", () => {
  const gifts = R.assignReceiptNumbers([
    gift({ donor_name: "Alex Kim", donor_email: "a1@example.org", donation_date: "2026-01-01" }),
    gift({ donor_name: "Alex Kim", donor_email: "a2@example.org", donation_date: "2026-02-01" }),
    gift({ donor_name: "alex kim", donor_email: "A1@example.org", donation_date: "2026-03-01" }),
    gift({ donor_name: "Alex Kim", donor_email: "a1@example.org", donation_date: "2025-03-01" })
  ]);
  const groups = R.groupForYearEnd(gifts);
  assert.equal(groups.length, 3);
  const a1 = groups.find((g) => g.donorEmail.toLowerCase() === "a1@example.org" && g.year === 2026);
  assert.equal(a1.gifts.length, 2);
});

test("year-end summary totals and statements", () => {
  const summaries = R.yearEndReceipts(sampleGifts(), org, "2027-01-15", "R");
  const jordan = summaries.find((s) => s.donor.name === "Jordan Hale");
  assert.equal(jordan.type, "summary");
  assert.equal(jordan.year, 2026);
  assert.match(jordan.receiptNumber, /^R-YE-2026-\d{4}$/);
  assert.equal(jordan.totals.paidCents, 25000 + 7500 + 30000);
  const all = texts(jordan.statements);
  assert.ok(all.includes("separate contributions are not added together to reach $250"));

  const ana = summaries.find((s) => s.donor.name === "Rivera, Ana");
  assert.ok(texts(ana.statements).includes("No single contribution listed here is $250 or more"));

  const priya = summaries.find((s) => s.donor.name === "Priya Shah");
  assert.equal(priya.totals.noncashCount, 1);
  assert.ok(texts(priya.statements).includes("Form 8283"));

  const morgan = summaries.find((s) => s.donor.name === "Lee, Morgan");
  assert.equal(morgan.totals.benefitCents, 4500);
  assert.equal(morgan.totals.deductibleCents, 10500);
  assert.ok(texts(morgan.statements).includes("Except where goods or services are listed"));

  const chris = summaries.find((s) => s.donor.name === "Chris Nguyen");
  assert.ok(texts(chris.statements).includes("intangible religious benefits"));
});

test("receipt log export lists every gift with receipt numbers", () => {
  const gifts = sampleGifts();
  const singles = gifts.map((g) => R.singleReceipt(g, org, "2027-01-15"));
  const rows = R.receiptLogRows(singles);
  assert.equal(rows.length, 11);
  assert.equal(rows[0][0], "receipt_number");
  const priya = rows.find((r) => r[2] === "Priya Shah");
  assert.equal(priya[7], "");
  assert.match(priya[8], /canned food/);
  const morgan = rows.find((r) => r[2] === "Lee, Morgan");
  assert.equal(morgan[10], "105.00");

  const summaries = R.yearEndReceipts(gifts, org, "2027-01-15", "R");
  const summaryRows = R.receiptLogRows(summaries);
  assert.equal(summaryRows.length, 11);
  const jordanRows = summaryRows.filter((r) => r[2] === "Jordan Hale");
  assert.equal(jordanRows.length, 3);
  assert.ok(jordanRows.every((r) => r[1] === "year-end summary" && r[13]));
  assert.ok(csv.toCsv(summaryRows).includes('"Rivera, Ana"'));
});

test("organization name is required", () => {
  assert.deepEqual(R.validateOrg({}), ["Organization name is required."]);
  assert.deepEqual(R.validateOrg({ name: "Pantry" }), []);
});

test("disclaimer wording is present", () => {
  assert.ok(R.DISCLAIMER.startsWith("For recordkeeping convenience; consult a qualified tax advisor for complex gifts"));
});
