/*
 * CSV parsing and writing for donation-receipt-generator.
 * Works as a classic browser script (window.DRG.csv) and as a CommonJS module in Node.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.DRG = root.DRG || {};
    root.DRG.csv = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /**
   * Parse CSV text into an array of rows (each row an array of strings).
   * Handles quoted fields, escaped quotes (""), commas and newlines inside
   * quotes, CRLF or LF line endings, and a leading UTF-8 BOM.
   * Blank lines are skipped. Throws if a quoted field is never closed.
   */
  function parseCsv(text) {
    if (typeof text !== "string") throw new TypeError("CSV input must be text.");
    var src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
    var rows = [];
    var row = [];
    var field = "";
    var inQuotes = false;
    var fieldStarted = false;
    var i = 0;
    var n = src.length;

    function endField() {
      row.push(field);
      field = "";
      fieldStarted = false;
    }
    function endRow() {
      endField();
      var blank = row.length === 1 && row[0].trim() === "";
      if (!blank) rows.push(row);
      row = [];
    }

    while (i < n) {
      var ch = src[i];
      if (inQuotes) {
        if (ch === '"') {
          if (src[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          inQuotes = false;
          i += 1;
          continue;
        }
        field += ch;
        i += 1;
        continue;
      }
      if (ch === '"') {
        if (field.trim() === "" && !fieldStarted) {
          inQuotes = true;
          fieldStarted = true;
          field = "";
          i += 1;
          continue;
        }
        // A quote in the middle of an unquoted field is kept literally.
        field += ch;
        i += 1;
        continue;
      }
      if (ch === ",") {
        endField();
        i += 1;
        continue;
      }
      if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && src[i + 1] === "\n") i += 1;
        endRow();
        i += 1;
        continue;
      }
      field += ch;
      i += 1;
    }
    if (inQuotes) {
      throw new Error("A quoted field is not closed. Check for a missing quotation mark.");
    }
    if (field !== "" || row.length > 0) endRow();
    return rows;
  }

  function normalizeHeader(h) {
    return String(h || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  // Accepted header names (normalized) for each field.
  var HEADER_ALIASES = {
    donor_name: ["donor_name", "donor", "name", "full_name", "donor_full_name"],
    donor_email: ["donor_email", "email", "email_address", "e_mail"],
    donor_address: ["donor_address", "address", "mailing_address", "street_address"],
    donation_date: ["donation_date", "date", "gift_date", "date_received", "received"],
    gift_type: ["gift_type", "type", "payment_method", "method", "donation_type"],
    amount: ["amount", "gift_amount", "donation_amount", "amount_usd", "total"],
    description: ["description", "item_description", "items", "property", "noncash_description", "goods"],
    goods_services_description: [
      "goods_services_description",
      "goods_or_services",
      "benefit_description",
      "benefits",
      "goods_services_provided"
    ],
    goods_services_fmv: [
      "goods_services_fmv",
      "goods_services_value",
      "benefit_value",
      "benefit_fmv",
      "fmv",
      "fair_market_value"
    ],
    intangible_religious_benefits: [
      "intangible_religious_benefits",
      "religious_benefits",
      "intangible_religious"
    ],
    receipt_number: ["receipt_number", "receipt_no", "receipt", "receipt_id"],
    fund: ["fund", "designation", "campaign"],
    memo: ["memo", "note", "notes", "comment", "comments"]
  };

  var REQUIRED_COLUMNS = ["donor_name", "donation_date"];

  /**
   * Turn CSV text into donation records keyed by canonical field names.
   * Returns { records, errors, columns, ignoredColumns }.
   * Each record has a 1-based "row" number counting the header as row 1,
   * matching what a spreadsheet shows.
   */
  function parseDonations(text) {
    var errors = [];
    var rows;
    try {
      rows = parseCsv(text);
    } catch (err) {
      return { records: [], errors: [err.message], columns: [], ignoredColumns: [] };
    }
    if (rows.length === 0) {
      return { records: [], errors: ["The CSV is empty."], columns: [], ignoredColumns: [] };
    }
    var header = rows[0].map(normalizeHeader);
    var index = {};
    var ignored = [];
    var found = [];
    header.forEach(function (h, col) {
      var canonical = null;
      Object.keys(HEADER_ALIASES).forEach(function (key) {
        if (canonical === null && HEADER_ALIASES[key].indexOf(h) !== -1) canonical = key;
      });
      if (canonical && index[canonical] === undefined) {
        index[canonical] = col;
        found.push(canonical);
      } else if (h) {
        ignored.push(rows[0][col].trim());
      }
    });
    REQUIRED_COLUMNS.forEach(function (key) {
      if (index[key] === undefined) {
        errors.push('Missing required column "' + key + '".');
      }
    });
    if (index.amount === undefined && index.description === undefined) {
      errors.push('The CSV needs an "amount" column, a "description" column, or both.');
    }
    if (errors.length) {
      return { records: [], errors: errors, columns: found, ignoredColumns: ignored };
    }

    var records = [];
    for (var r = 1; r < rows.length; r += 1) {
      var cells = rows[r];
      var rec = { row: r + 1 };
      Object.keys(HEADER_ALIASES).forEach(function (key) {
        var col = index[key];
        rec[key] = col === undefined ? "" : String(cells[col] === undefined ? "" : cells[col]).trim();
      });
      if (cells.length > header.length) {
        rec._extraCells = cells.length - header.length;
      }
      records.push(rec);
    }
    if (records.length === 0) errors.push("The CSV has a header row but no donation rows.");
    return { records: records, errors: errors, columns: found, ignoredColumns: ignored };
  }

  function escapeCell(value) {
    var s = value === null || value === undefined ? "" : String(value);
    // Guard spreadsheet apps against formula injection in exported text.
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\$?[\d,.]+$/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCsv(rows) {
    return rows
      .map(function (row) {
        return row.map(escapeCell).join(",");
      })
      .join("\r\n") + "\r\n";
  }

  return {
    parseCsv: parseCsv,
    parseDonations: parseDonations,
    normalizeHeader: normalizeHeader,
    toCsv: toCsv,
    HEADER_ALIASES: HEADER_ALIASES
  };
});
