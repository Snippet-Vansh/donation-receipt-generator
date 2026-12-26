/*
 * Donation receipt rules for donation-receipt-generator.
 * Pure functions: validation, IRS acknowledgment wording, year-end grouping,
 * receipt numbering, and receipt-log export. No DOM access.
 * Works as a classic browser script (window.DRG.receipts) and in Node.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.DRG = root.DRG || {};
    root.DRG.receipts = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Thresholds in cents.
  var ACK_THRESHOLD = 25000; // written acknowledgment for a single gift of $250 or more
  var QUID_PRO_QUO_THRESHOLD = 7500; // disclosure statement when a payment over $75 is partly for goods or services

  var DISCLAIMER =
    "For recordkeeping convenience; consult a qualified tax advisor for complex gifts. " +
    "This receipt reflects U.S. federal income tax recordkeeping rules and is not tax or legal advice.";

  var NO_GOODS = "No goods or services were provided in exchange for this contribution.";
  var RELIGIOUS =
    "The goods or services provided in return for this contribution consisted entirely of intangible religious benefits.";

  var MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  // ---------- money ----------

  /** Parse a money string into integer cents. Returns null when blank, NaN when invalid. */
  function parseMoney(value) {
    if (value === null || value === undefined) return null;
    var s = String(value).trim();
    if (s === "") return null;
    s = s.replace(/^(usd|\$)\s*/i, "").replace(/\s*(usd)$/i, "").replace(/,/g, "").trim();
    if (!/^\d+(\.\d{1,2})?$/.test(s) && !/^\.\d{1,2}$/.test(s)) return NaN;
    var parts = s.split(".");
    var dollars = parts[0] === "" ? 0 : parseInt(parts[0], 10);
    var cents = parts[1] ? parseInt((parts[1] + "0").slice(0, 2), 10) : 0;
    return dollars * 100 + cents;
  }

  function formatMoney(cents) {
    if (cents === null || cents === undefined || isNaN(cents)) return "";
    var negative = cents < 0;
    var abs = Math.abs(Math.round(cents));
    var dollars = Math.floor(abs / 100).toString();
    var rem = (abs % 100).toString().padStart(2, "0");
    dollars = dollars.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (negative ? "-$" : "$") + dollars + "." + rem;
  }

  function centsToDecimal(cents) {
    if (cents === null || cents === undefined || isNaN(cents)) return "";
    return (cents / 100).toFixed(2);
  }

  // ---------- dates ----------

  function isLeap(y) {
    return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  }

  function daysInMonth(y, m) {
    return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  }

  /** Parse YYYY-MM-DD, M/D/YYYY, or M-D-YYYY. Returns { y, m, d, iso } or null. */
  function parseDate(value) {
    var s = String(value || "").trim();
    var y, m, d;
    var iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    var us = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(s);
    if (iso) {
      y = +iso[1]; m = +iso[2]; d = +iso[3];
    } else if (us) {
      m = +us[1]; d = +us[2]; y = +us[3];
    } else {
      return null;
    }
    if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
    return {
      y: y, m: m, d: d,
      iso: y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0")
    };
  }

  function formatDate(iso) {
    var p = parseDate(iso);
    if (!p) return String(iso || "");
    return MONTHS[p.m - 1] + " " + p.d + ", " + p.y;
  }

  // ---------- gift types ----------

  var CASH_TYPES = {
    cash: "Cash", check: "Check", cheque: "Check", card: "Card", credit_card: "Card",
    debit_card: "Card", "credit card": "Card", ach: "Bank transfer", bank: "Bank transfer",
    "bank transfer": "Bank transfer", transfer: "Bank transfer", online: "Online payment",
    paypal: "Online payment", payroll: "Payroll deduction", monetary: "Cash, check, or card",
    money: "Cash, check, or card", "": "Cash, check, or card"
  };
  var NONCASH_TYPES = ["noncash", "non cash", "non-cash", "in kind", "in-kind", "inkind", "goods", "property", "items", "stock", "securities"];

  function classifyGiftType(value) {
    var s = String(value || "").trim().toLowerCase().replace(/[_]+/g, " ");
    var compact = s.replace(/[\s-]+/g, "");
    if (NONCASH_TYPES.indexOf(s) !== -1 || compact === "noncash" || compact === "inkind") {
      return { kind: "noncash", label: compact === "stock" || compact === "securities" ? "Non-cash (securities)" : "Non-cash goods or property" };
    }
    if (Object.prototype.hasOwnProperty.call(CASH_TYPES, s)) {
      return { kind: "cash", label: CASH_TYPES[s] };
    }
    if (Object.prototype.hasOwnProperty.call(CASH_TYPES, compact)) {
      return { kind: "cash", label: CASH_TYPES[compact] };
    }
    return null;
  }

  function truthy(v) {
    return /^(y|yes|true|1|x)$/i.test(String(v || "").trim());
  }

  // ---------- validation ----------

  /**
   * Validate and normalize one donation record (from the form or a CSV row).
   * Returns { ok, errors: [], warnings: [], gift }.
   */
  function validateDonation(input) {
    var errors = [];
    var warnings = [];
    var where = input.row ? "Row " + input.row + ": " : "";
    var donorName = String(input.donor_name || "").trim();
    if (!donorName) errors.push(where + "Donor name is required.");

    var date = parseDate(input.donation_date);
    if (!String(input.donation_date || "").trim()) errors.push(where + "Donation date is required.");
    else if (!date) errors.push(where + 'Donation date "' + String(input.donation_date).trim() + '" is not a valid date (use YYYY-MM-DD or MM/DD/YYYY).');

    var type = classifyGiftType(input.gift_type);
    var amount = parseMoney(input.amount);
    var description = String(input.description || "").trim();

    if (!type) {
      errors.push(where + 'Gift type "' + String(input.gift_type).trim() + '" is not recognized (use cash, check, card, or noncash).');
    } else if (!String(input.gift_type || "").trim()) {
      // Infer: a description without an amount means a non-cash gift.
      if (description && (amount === null)) type = { kind: "noncash", label: "Non-cash goods or property" };
    }

    if (type && type.kind === "cash") {
      if (amount === null) errors.push(where + "Amount is required for a cash, check, or card gift.");
      else if (isNaN(amount)) errors.push(where + 'Amount "' + String(input.amount).trim() + '" is not a valid dollar amount.');
      else if (amount <= 0) errors.push(where + "Amount must be greater than zero.");
      if (description) warnings.push(where + "Item description is ignored for a cash, check, or card gift.");
    }
    if (type && type.kind === "noncash") {
      if (!description) errors.push(where + "A description of the donated property is required for a non-cash gift.");
      if (amount !== null && !isNaN(amount) && amount > 0) {
        warnings.push(where + "Amount ignored: non-cash gifts are described without a dollar value, because the donor determines the value.");
      }
    }

    var religious = truthy(input.intangible_religious_benefits);
    var fmv = parseMoney(input.goods_services_fmv);
    var benefitDesc = String(input.goods_services_description || "").trim();
    if (fmv !== null && isNaN(fmv)) {
      errors.push(where + 'Goods/services value "' + String(input.goods_services_fmv).trim() + '" is not a valid dollar amount.');
      fmv = null;
    }
    if (fmv !== null && fmv < 0) errors.push(where + "Goods/services value cannot be negative.");
    if (religious && fmv) warnings.push(where + "Intangible religious benefits have no goods/services value; the value was ignored.");
    if (religious) fmv = 0;
    if (fmv === null) fmv = 0;
    if (fmv > 0 && !benefitDesc) {
      warnings.push(where + "Goods or services were valued but not described; the receipt will say \"goods or services\" without a description.");
    }
    if (fmv === 0 && benefitDesc && !religious) {
      warnings.push(where + "Goods or services are described but have no value; treated as no goods or services provided.");
      benefitDesc = "";
    }
    if (type && type.kind === "cash" && fmv > 0 && amount !== null && !isNaN(amount) && fmv > amount) {
      errors.push(where + "The value of goods or services (" + formatMoney(fmv) + ") is more than the amount paid (" + formatMoney(amount) + ").");
    }
    if (input._extraCells) {
      warnings.push(where + "This row has more values than the header has columns; extra values were ignored.");
    }

    var email = String(input.donor_email || "").trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      warnings.push(where + 'Donor email "' + email + '" does not look like an email address.');
    }

    var gift = {
      row: input.row || null,
      donorName: donorName,
      donorEmail: email,
      donorAddress: String(input.donor_address || "").trim(),
      date: date ? date.iso : "",
      year: date ? date.y : null,
      kind: type ? type.kind : "",
      typeLabel: type ? type.label : "",
      amountCents: type && type.kind === "cash" && amount !== null && !isNaN(amount) ? amount : null,
      description: type && type.kind === "noncash" ? description : "",
      benefitDescription: fmv > 0 ? benefitDesc : "",
      benefitFmvCents: fmv > 0 ? fmv : 0,
      religiousBenefits: religious,
      receiptNumber: String(input.receipt_number || "").trim(),
      fund: String(input.fund || "").trim(),
      memo: String(input.memo || "").trim()
    };
    return { ok: errors.length === 0, errors: errors, warnings: warnings, gift: gift };
  }

  function validateOrg(org) {
    var errors = [];
    org = org || {};
    if (!String(org.name || "").trim()) errors.push("Organization name is required.");
    return errors;
  }

  // ---------- numbering ----------

  function pad(n, width) {
    return String(n).padStart(width, "0");
  }

  /**
   * Assign receipt numbers. Gifts that already carry a number keep it.
   * Others get PREFIX-YYYY-NNNN, numbered in date order within each year,
   * skipping numbers already used in the input.
   */
  function assignReceiptNumbers(gifts, prefix) {
    prefix = String(prefix || "R").trim() || "R";
    var used = {};
    gifts.forEach(function (g) {
      if (g.receiptNumber) used[g.receiptNumber.toLowerCase()] = true;
    });
    var order = gifts.map(function (g, i) { return i; }).sort(function (a, b) {
      if (gifts[a].date !== gifts[b].date) return gifts[a].date < gifts[b].date ? -1 : 1;
      return a - b;
    });
    var counters = {};
    var result = gifts.map(function (g) { return Object.assign({}, g); });
    order.forEach(function (i) {
      var g = result[i];
      if (g.receiptNumber) return;
      var year = g.year || "";
      counters[year] = counters[year] || 0;
      var candidate;
      do {
        counters[year] += 1;
        candidate = prefix + "-" + year + "-" + pad(counters[year], 4);
      } while (used[candidate.toLowerCase()]);
      used[candidate.toLowerCase()] = true;
      g.receiptNumber = candidate;
      g.autoNumbered = true;
    });
    return result;
  }

  // ---------- wording ----------

  function benefitName(g) {
    return g.benefitDescription || "goods or services";
  }

  /**
   * Build the acknowledgment statements for one gift.
   * Returns an array of { kind, text } where kind is one of
   * "acknowledgment", "goods", "quidproquo", "noncash", "note".
   */
  function giftStatements(g) {
    var out = [];
    var hasBenefit = g.benefitFmvCents > 0;
    var isAck = g.kind === "noncash" || (g.amountCents !== null && g.amountCents >= ACK_THRESHOLD);

    if (g.kind === "noncash") {
      out.push({
        kind: "acknowledgment",
        text: "This written acknowledgment describes the donated property and does not state its value. The donor is responsible for determining the fair market value of donated property."
      });
    } else if (isAck) {
      out.push({
        kind: "acknowledgment",
        text: "This written acknowledgment is provided for a contribution of $250 or more."
      });
    }

    if (g.religiousBenefits) {
      out.push({ kind: "goods", text: RELIGIOUS });
    } else if (!hasBenefit) {
      out.push({ kind: "goods", text: NO_GOODS });
    } else if (g.kind === "noncash") {
      out.push({
        kind: "quidproquo",
        text: "In return for this donation, the organization provided " + benefitName(g) +
          ", with a good faith estimate of fair market value of " + formatMoney(g.benefitFmvCents) +
          ". The deductible amount is limited to the excess of the value of the donated property over the value of the goods or services provided in return."
      });
    } else {
      var deductible = Math.max(0, g.amountCents - g.benefitFmvCents);
      var text = "In return for this contribution, the organization provided " + benefitName(g) + ".";
      if (g.amountCents > QUID_PRO_QUO_THRESHOLD) {
        text = "Disclosure statement: this payment is partly a contribution and partly in return for " + benefitName(g) + ". " +
          "The amount of the contribution that is deductible for federal income tax purposes is limited to the excess of the money contributed over the value of the goods or services provided.";
      }
      out.push({ kind: "quidproquo", text: text });
      out.push({
        kind: "quidproquo-figures",
        figures: [
          ["Total payment", formatMoney(g.amountCents)],
          ["Good faith estimate of goods or services provided", formatMoney(g.benefitFmvCents)],
          ["Deductible contribution (payment minus estimate)", formatMoney(deductible)]
        ]
      });
      if (g.amountCents <= QUID_PRO_QUO_THRESHOLD) {
        out.push({
          kind: "note",
          text: "A written disclosure statement is required when a payment of more than $75 is partly a contribution and partly for goods or services. These figures are shown for the donor's records."
        });
      }
    }

    if (g.kind === "noncash") {
      out.push({
        kind: "noncash",
        text: "Reminder for the donor: if total deductions for all non-cash contributions for the year are more than $500, IRS Form 8283, Noncash Charitable Contributions, generally must be filed. An item or group of similar items valued at more than $5,000 generally needs a qualified appraisal."
      });
    }
    return out;
  }

  function deductibleCents(g) {
    if (g.kind !== "cash" || g.amountCents === null) return null;
    return Math.max(0, g.amountCents - (g.benefitFmvCents || 0));
  }

  // ---------- receipts ----------

  function singleReceipt(g, org, issuedDate) {
    return {
      type: "single",
      receiptNumber: g.receiptNumber,
      issuedDate: issuedDate || "",
      org: org,
      donor: { name: g.donorName, email: g.donorEmail, address: g.donorAddress },
      gifts: [g],
      statements: giftStatements(g),
      title: g.kind === "noncash" ? "Donation Receipt: Non-Cash Gift" : "Donation Receipt"
    };
  }

  function donorKey(g) {
    return g.donorName.toLowerCase().replace(/\s+/g, " ") + "|" + g.donorEmail.toLowerCase();
  }

  /**
   * Group gifts into consolidated year-end summaries by donor and calendar year.
   * Donors are matched by name (case-insensitive) and email. A donor whose rows
   * have no email is merged with the same name that has exactly one email.
   */
  function groupForYearEnd(gifts) {
    var emailsByName = {};
    gifts.forEach(function (g) {
      var name = g.donorName.toLowerCase().replace(/\s+/g, " ");
      emailsByName[name] = emailsByName[name] || {};
      if (g.donorEmail) emailsByName[name][g.donorEmail.toLowerCase()] = true;
    });
    var groups = {};
    var order = [];
    gifts.forEach(function (g) {
      var name = g.donorName.toLowerCase().replace(/\s+/g, " ");
      var email = g.donorEmail.toLowerCase();
      if (!email) {
        var known = Object.keys(emailsByName[name]);
        if (known.length === 1) email = known[0];
      }
      var key = name + "|" + email + "|" + g.year;
      if (!groups[key]) {
        groups[key] = { key: key, donorName: g.donorName, donorEmail: "", donorAddress: "", year: g.year, gifts: [] };
        order.push(key);
      }
      var grp = groups[key];
      if (!grp.donorEmail && g.donorEmail) grp.donorEmail = g.donorEmail;
      if (!grp.donorAddress && g.donorAddress) grp.donorAddress = g.donorAddress;
      grp.gifts.push(g);
    });
    return order.map(function (k) {
      var grp = groups[k];
      grp.gifts = grp.gifts.slice().sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? -1 : 1;
        return 0;
      });
      return grp;
    }).sort(function (a, b) {
      var an = a.donorName.toLowerCase(), bn = b.donorName.toLowerCase();
      if (an !== bn) return an < bn ? -1 : 1;
      return a.year - b.year;
    });
  }

  function summaryStatements(grp) {
    var out = [];
    var cash = grp.gifts.filter(function (g) { return g.kind === "cash"; });
    var noncash = grp.gifts.filter(function (g) { return g.kind === "noncash"; });
    var large = grp.gifts.filter(function (g) {
      return g.kind === "noncash" || (g.amountCents !== null && g.amountCents >= ACK_THRESHOLD);
    });
    if (large.length) {
      out.push({
        kind: "acknowledgment",
        text: "This consolidated written acknowledgment lists each contribution. Contributions of $250 or more are listed individually in the table above; separate contributions are not added together to reach $250."
      });
    } else {
      out.push({
        kind: "note",
        text: "No single contribution listed here is $250 or more. Separate contributions are not added together to reach $250."
      });
    }
    var anyBenefit = grp.gifts.some(function (g) { return g.benefitFmvCents > 0; });
    var anyReligious = grp.gifts.some(function (g) { return g.religiousBenefits; });
    if (!anyBenefit && !anyReligious) {
      out.push({ kind: "goods", text: "No goods or services were provided in exchange for these contributions." });
    } else {
      out.push({
        kind: "goods",
        text: "Except where goods or services are listed for a contribution in the table above, no goods or services were provided in exchange for these contributions."
      });
      if (anyReligious) out.push({ kind: "goods", text: RELIGIOUS.replace("this contribution", "the contributions marked \"intangible religious benefits only\"") });
    }
    if (noncash.length) {
      out.push({
        kind: "noncash",
        text: "Non-cash gifts are described without a dollar value. The donor is responsible for determining fair market value. If total deductions for all non-cash contributions for the year are more than $500, IRS Form 8283 generally must be filed, and an item or group of similar items valued at more than $5,000 generally needs a qualified appraisal."
      });
    }
    var totals = summaryTotals(grp);
    return { statements: out, totals: totals, cashCount: cash.length, noncashCount: noncash.length };
  }

  function summaryTotals(grp) {
    var paid = 0, benefits = 0, deductible = 0, noncash = 0;
    grp.gifts.forEach(function (g) {
      if (g.kind === "cash") {
        paid += g.amountCents;
        benefits += g.benefitFmvCents || 0;
        deductible += deductibleCents(g);
      } else {
        noncash += 1;
      }
    });
    return { paidCents: paid, benefitCents: benefits, deductibleCents: deductible, noncashCount: noncash };
  }

  function yearEndReceipts(gifts, org, issuedDate, prefix) {
    prefix = String(prefix || "R").trim() || "R";
    var groups = groupForYearEnd(gifts);
    var counters = {};
    return groups.map(function (grp) {
      counters[grp.year] = (counters[grp.year] || 0) + 1;
      var s = summaryStatements(grp);
      return {
        type: "summary",
        receiptNumber: prefix + "-YE-" + grp.year + "-" + pad(counters[grp.year], 4),
        issuedDate: issuedDate || "",
        org: org,
        donor: { name: grp.donorName, email: grp.donorEmail, address: grp.donorAddress },
        year: grp.year,
        gifts: grp.gifts,
        totals: s.totals,
        statements: s.statements,
        title: "Year-End Contribution Summary for " + grp.year
      };
    });
  }

  // ---------- export ----------

  function receiptLogRows(receipts) {
    var rows = [[
      "receipt_number", "receipt_type", "donor_name", "donor_email", "donation_date", "tax_year",
      "gift_type", "amount", "description", "goods_services_fmv", "deductible_amount", "fund", "memo", "gift_receipt_number"
    ]];
    receipts.forEach(function (r) {
      r.gifts.forEach(function (g) {
        var ded = deductibleCents(g);
        rows.push([
          r.receiptNumber,
          r.type === "summary" ? "year-end summary" : "individual",
          g.donorName,
          g.donorEmail,
          g.date,
          g.year,
          g.kind === "noncash" ? "noncash" : g.typeLabel.toLowerCase(),
          g.kind === "cash" ? centsToDecimal(g.amountCents) : "",
          g.description,
          g.benefitFmvCents ? centsToDecimal(g.benefitFmvCents) : "",
          ded === null ? "" : centsToDecimal(ded),
          g.fund,
          g.memo,
          r.type === "summary" ? g.receiptNumber : ""
        ]);
      });
    });
    return rows;
  }

  return {
    ACK_THRESHOLD: ACK_THRESHOLD,
    QUID_PRO_QUO_THRESHOLD: QUID_PRO_QUO_THRESHOLD,
    DISCLAIMER: DISCLAIMER,
    NO_GOODS: NO_GOODS,
    RELIGIOUS: RELIGIOUS,
    parseMoney: parseMoney,
    formatMoney: formatMoney,
    centsToDecimal: centsToDecimal,
    parseDate: parseDate,
    formatDate: formatDate,
    classifyGiftType: classifyGiftType,
    validateDonation: validateDonation,
    validateOrg: validateOrg,
    assignReceiptNumbers: assignReceiptNumbers,
    giftStatements: giftStatements,
    deductibleCents: deductibleCents,
    singleReceipt: singleReceipt,
    groupForYearEnd: groupForYearEnd,
    summaryTotals: summaryTotals,
    yearEndReceipts: yearEndReceipts,
    receiptLogRows: receiptLogRows,
    donorKey: donorKey
  };
});
