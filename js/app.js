/* UI wiring for donation-receipt-generator. All data stays in the browser. */
(function () {
  "use strict";

  var csv = window.DRG.csv;
  var R = window.DRG.receipts;
  var ORG_KEY = "donation-receipt-generator:org:v1";

  var $ = function (id) { return document.getElementById(id); };

  var state = { receipts: [], logName: "receipt-log.csv" };

  // ---------- helpers ----------

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "class") node.className = attrs[k];
        else if (k === "text") node.textContent = attrs[k];
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined) return;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  }

  function todayIso() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function showAlert(container, kind, title, items) {
    container.textContent = "";
    container.className = "alert alert-" + kind;
    if (title) container.appendChild(el("p", { text: title }));
    if (items && items.length) {
      container.appendChild(el("ul", null, items.map(function (t) { return el("li", { text: t }); })));
    }
    container.hidden = false;
  }

  function download(filename, text, type) {
    var blob = new Blob([text], { type: type || "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = el("a", { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // ---------- organization ----------

  var orgForm = $("org-form");
  var orgLogo = ""; // logo as a data URL
  var orgFields = ["name", "ein", "status", "address", "email", "phone", "signer", "signerTitle", "prefix"];

  function readOrg() {
    var org = {};
    orgFields.forEach(function (f) {
      var input = orgForm.elements[f];
      org[f] = input ? String(input.value || "").trim() : "";
    });
    if (!org.prefix) org.prefix = "R";
    org.logo = orgLogo;
    return org;
  }

  function writeOrg(org) {
    orgLogo = org.logo || "";
    orgFields.forEach(function (f) {
      var input = orgForm.elements[f];
      if (input && org[f] !== undefined && org[f] !== null) input.value = org[f];
    });
  }

  function loadOrg() {
    try {
      var raw = localStorage.getItem(ORG_KEY);
      if (raw) writeOrg(JSON.parse(raw));
    } catch (e) { /* storage unavailable: the form still works for this visit */ }
    updateOrgSummary();
  }

  function saveOrg() {
    try {
      localStorage.setItem(ORG_KEY, JSON.stringify(readOrg()));
      return true;
    } catch (e) {
      return false;
    }
  }

  function showLogoMessage(text) {
    $("org-logo-error").textContent = text;
    $("org-logo-error").hidden = !text;
  }

  // Read the chosen image, shrink it to fit within 600px, and save it.
  $("org-logo").addEventListener("change", function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    showLogoMessage("");
    if (!/^image\/(png|jpeg|svg\+xml)$/.test(file.type)) {
      showLogoMessage("Please choose a PNG, JPG, or SVG image.");
      return;
    }
    var reader = new FileReader();
    reader.onerror = function () { showLogoMessage("The logo could not be read."); };
    reader.onload = function () {
      var img = new Image();
      img.onerror = function () { showLogoMessage("The logo could not be read."); };
      img.onload = function () {
        var width = img.width || 300;
        var height = img.height || 300;
        var scale = Math.min(1, 600 / width, 600 / height);
        var canvas = el("canvas");
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        orgLogo = canvas.toDataURL("image/png");
        if (!saveOrg()) showLogoMessage("The logo could not be saved. It will be used for this visit only.");
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  function updateOrgSummary() {
    var org = readOrg();
    $("org-summary").textContent = org.name ? org.name : "Not set yet";
  }

  function checkOrg() {
    var errors = R.validateOrg(readOrg());
    var input = $("org-name");
    var err = $("org-name-error");
    if (errors.length) {
      input.setAttribute("aria-invalid", "true");
      err.textContent = errors[0];
      err.hidden = false;
      $("org-details").open = true;
      input.focus();
      return false;
    }
    input.removeAttribute("aria-invalid");
    err.hidden = true;
    return true;
  }

  orgForm.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!checkOrg()) return;
    var ok = saveOrg();
    updateOrgSummary();
    $("org-status-msg").textContent = ok ? "Organization details saved in this browser." : "Saved for this visit only; this browser is blocking local storage.";
  });

  orgForm.addEventListener("input", updateOrgSummary);

  $("clear-org").addEventListener("click", function () {
    try { localStorage.removeItem(ORG_KEY); } catch (e) { /* ignore */ }
    orgForm.reset();
    orgLogo = "";
    showLogoMessage("");
    orgFields.forEach(function (f) {
      if (f !== "status" && f !== "prefix") orgForm.elements[f].value = "";
    });
    updateOrgSummary();
    $("org-status-msg").textContent = "Saved organization details cleared from this browser.";
  });

  // ---------- tabs ----------

  var tabs = [$("tab-single"), $("tab-batch")];
  function selectTab(tab) {
    tabs.forEach(function (t) {
      var selected = t === tab;
      t.setAttribute("aria-selected", selected ? "true" : "false");
      t.tabIndex = selected ? 0 : -1;
      $(t.getAttribute("aria-controls")).hidden = !selected;
    });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { selectTab(t); });
    t.addEventListener("keydown", function (e) {
      var next = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") next = tabs[(i + 1) % tabs.length];
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = tabs[(i - 1 + tabs.length) % tabs.length];
      if (e.key === "Home") next = tabs[0];
      if (e.key === "End") next = tabs[tabs.length - 1];
      if (next) {
        e.preventDefault();
        selectTab(next);
        next.focus();
      }
    });
  });

  // ---------- single receipt ----------

  var singleForm = $("single-form");

  function syncGiftType() {
    var noncash = singleForm.elements.gift_type.value === "noncash";
    $("desc-field").hidden = !noncash;
    $("amount-field").hidden = noncash;
    $("cash-fields").hidden = noncash;
  }
  singleForm.addEventListener("change", function (e) {
    if (e.target.name === "gift_type") syncGiftType();
  });
  singleForm.addEventListener("reset", function () {
    setTimeout(function () {
      syncGiftType();
      $("single-errors").hidden = true;
      singleForm.querySelectorAll("[aria-invalid]").forEach(function (n) { n.removeAttribute("aria-invalid"); });
    }, 0);
  });

  singleForm.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!checkOrg()) return;
    var f = singleForm.elements;
    var noncash = f.gift_type.value === "noncash";
    var record = {
      donor_name: f.donor_name.value,
      donor_email: f.donor_email.value,
      donor_address: f.donor_address.value,
      donation_date: f.donation_date.value,
      gift_type: noncash ? "noncash" : f.method.value,
      amount: noncash ? "" : f.amount.value,
      description: noncash ? f.description.value : "",
      goods_services_description: f.goods_services_description.value,
      goods_services_fmv: f.goods_services_fmv.value,
      intangible_religious_benefits: f.intangible_religious_benefits.checked ? "yes" : "",
      receipt_number: f.receipt_number.value,
      fund: f.fund.value,
      memo: f.memo.value
    };
    var result = R.validateDonation(record);
    var box = $("single-errors");
    ["s-donor", "s-date", "s-amount", "s-description", "s-benefit-fmv"].forEach(function (id) {
      $(id).removeAttribute("aria-invalid");
    });
    if (!result.ok) {
      showAlert(box, "error", "Please fix the following:", result.errors);
      if (!record.donor_name.trim()) $("s-donor").setAttribute("aria-invalid", "true");
      if (!R.parseDate(record.donation_date)) $("s-date").setAttribute("aria-invalid", "true");
      if (!noncash && (R.parseMoney(record.amount) === null || !(R.parseMoney(record.amount) > 0))) $("s-amount").setAttribute("aria-invalid", "true");
      if (noncash && !record.description.trim()) $("s-description").setAttribute("aria-invalid", "true");
      box.scrollIntoView({ block: "nearest" });
      return;
    }
    if (result.warnings.length) showAlert(box, "warn", "Please check:", result.warnings);
    else box.hidden = true;

    var org = readOrg();
    saveOrg();
    updateOrgSummary();
    var gifts = R.assignReceiptNumbers([result.gift], org.prefix);
    var issued = f.issued_date.value || todayIso();
    state.receipts = [R.singleReceipt(gifts[0], org, issued)];
    state.logName = "receipt-log-" + gifts[0].receiptNumber + ".csv";
    renderReceipts();
    $("output-status").textContent = "Receipt " + gifts[0].receiptNumber + " is ready.";
  });

  // ---------- batch ----------

  var batch = { records: [], results: [], fileErrors: [] };

  $("csv-file").addEventListener("change", function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      $("csv-text").value = String(reader.result || "");
      previewCsv();
    };
    reader.onerror = function () {
      showAlert($("batch-messages"), "error", "The file could not be read. Try pasting the CSV text instead.");
    };
    reader.readAsText(file);
  });

  $("load-sample").addEventListener("click", function () {
    function use(text) {
      $("csv-text").value = text;
      previewCsv();
      $("csv-text").focus();
    }
    if (window.DRG.sampleCsv) return use(window.DRG.sampleCsv);
    fetch("sample-donations.csv")
      .then(function (res) {
        if (!res.ok) throw new Error("sample not available");
        return res.text();
      })
      .then(use)
      .catch(function () {
        showAlert($("batch-messages"), "warn", "The sample could not be loaded. Download sample-donations.csv and open it, or paste its contents below.");
      });
  });

  function previewCsv() {
    var text = $("csv-text").value;
    var messages = $("batch-messages");
    batch = { records: [], results: [], fileErrors: [] };
    if (!text.trim()) {
      showAlert(messages, "warn", "Upload, paste, or load a CSV first.");
      $("preview-wrap").hidden = true;
      return batch;
    }
    var parsed = csv.parseDonations(text);
    if (parsed.errors.length) {
      showAlert(messages, "error", "The CSV could not be used:", parsed.errors);
      $("preview-wrap").hidden = true;
      batch.fileErrors = parsed.errors;
      return batch;
    }
    batch.records = parsed.records;
    batch.results = parsed.records.map(R.validateDonation);

    var bad = batch.results.filter(function (r) { return !r.ok; }).length;
    var warned = batch.results.filter(function (r) { return r.ok && r.warnings.length; }).length;
    var good = batch.results.length - bad;
    var notes = [];
    if (parsed.ignoredColumns.length) notes.push("Ignored unrecognized columns: " + parsed.ignoredColumns.join(", ") + ".");
    if (bad) notes.push(bad + (bad === 1 ? " row has" : " rows have") + " errors and will be skipped.");
    if (warned) notes.push(warned + (warned === 1 ? " row has" : " rows have") + " warnings; please review.");
    showAlert(messages, bad ? "warn" : "ok", good + " of " + batch.results.length + " rows are ready.", notes);

    var body = $("preview-body");
    body.textContent = "";
    parsed.records.forEach(function (rec, i) {
      var res = batch.results[i];
      var g = res.gift;
      var status = !res.ok ? "Error" : res.warnings.length ? "Warning" : "Ready";
      var badge = el("span", { class: "badge badge-" + (!res.ok ? "error" : res.warnings.length ? "warn" : "ok"), text: status });
      var statusCell = el("td", null, [badge]);
      var notesList = res.errors.concat(res.warnings).map(function (t) {
        return el("li", { class: res.errors.indexOf(t) !== -1 ? "note-error" : "note-warn", text: t.replace(/^Row \d+: /, "") });
      });
      if (notesList.length) statusCell.appendChild(el("ul", { class: "row-notes" }, notesList));
      var giftLabel = g.kind === "noncash" ? "Non-cash" : g.kind === "cash" ? g.typeLabel : (rec.gift_type || "—");
      var amountOrDesc = g.kind === "noncash" ? (g.description || rec.description) : (g.amountCents !== null ? R.formatMoney(g.amountCents) : rec.amount);
      var inReturn = g.religiousBenefits ? "Intangible religious benefits" : g.benefitFmvCents ? R.formatMoney(g.benefitFmvCents) + (g.benefitDescription ? " (" + g.benefitDescription + ")" : "") : "None";
      var tr = el("tr", { class: res.ok ? "" : "row-error" }, [
        el("td", { text: String(rec.row) }),
        el("td", { text: rec.donor_name || "—" }),
        el("td", { text: g.date ? R.formatDate(g.date) : (rec.donation_date || "—") }),
        el("td", { text: giftLabel }),
        el("td", { text: amountOrDesc || "—" }),
        el("td", { text: inReturn }),
        statusCell
      ]);
      body.appendChild(tr);
    });
    $("preview-wrap").hidden = false;
    return batch;
  }

  $("preview-csv").addEventListener("click", previewCsv);

  $("generate-batch").addEventListener("click", function () {
    if (!checkOrg()) return;
    var b = previewCsv();
    if (b.fileErrors.length || !b.results.length) return;
    var gifts = b.results.filter(function (r) { return r.ok; }).map(function (r) { return r.gift; });
    if (!gifts.length) {
      showAlert($("batch-messages"), "error", "No rows are ready. Fix the errors shown in the preview and try again.");
      return;
    }
    var org = readOrg();
    saveOrg();
    updateOrgSummary();
    gifts = R.assignReceiptNumbers(gifts, org.prefix);
    var issued = $("b-issued").value || todayIso();
    var mode = document.querySelector('input[name="batch_output"]:checked').value;
    if (mode === "summary") {
      state.receipts = R.yearEndReceipts(gifts, org, issued, org.prefix);
      state.logName = "receipt-log-year-end.csv";
    } else {
      state.receipts = gifts.map(function (g) { return R.singleReceipt(g, org, issued); });
      state.logName = "receipt-log.csv";
    }
    renderReceipts();
    var skipped = b.results.length - gifts.length;
    $("output-status").textContent = state.receipts.length + (state.receipts.length === 1 ? " receipt" : " receipts") + " ready" +
      (skipped ? "; " + skipped + (skipped === 1 ? " row" : " rows") + " with errors skipped." : ".");
  });

  // ---------- rendering receipts ----------

  function orgLines(org) {
    var lines = [];
    if (org.address) lines.push(org.address);
    var contact = [org.email, org.phone].filter(Boolean).join("  ·  ");
    if (contact) lines.push(contact);
    if (org.ein) lines.push("EIN: " + org.ein);
    if (org.status) lines.push(org.status);
    return lines;
  }

  function renderStatements(statements) {
    var frag = document.createDocumentFragment();
    statements.forEach(function (s) {
      if (s.figures) {
        var table = el("table", { class: "figures" }, [
          el("tbody", null, s.figures.map(function (row) {
            return el("tr", null, [el("td", { text: row[0] }), el("td", { text: row[1] })]);
          }))
        ]);
        frag.appendChild(table);
      } else {
        frag.appendChild(el("p", { class: "statement " + s.kind, text: s.text }));
      }
    });
    return frag;
  }

  function giftDescriptionCell(g) {
    if (g.kind === "noncash") return g.description;
    return "";
  }

  function returnCell(g) {
    if (g.religiousBenefits) return "Intangible religious benefits only";
    if (g.benefitFmvCents > 0) {
      var ded = R.deductibleCents(g);
      var s = (g.benefitDescription ? g.benefitDescription + ", " : "") + "value " + R.formatMoney(g.benefitFmvCents);
      if (ded !== null) s += "; deductible " + R.formatMoney(ded);
      return s;
    }
    return "None";
  }

  function renderReceipt(r) {
    var org = r.org || {};
    var article = el("article", { class: "receipt", "aria-label": r.title + " " + r.receiptNumber });

    var orgBlock = el("div", { class: "receipt-org" }, [el("p", { class: "receipt-org-name", text: org.name || "" })]);
    orgLines(org).forEach(function (line) { orgBlock.appendChild(el("p", { text: line })); });
    // Empty alt: the organization name is printed right beside the logo.
    if (org.logo) orgBlock.insertBefore(el("img", { class: "receipt-logo", src: org.logo, alt: "" }), orgBlock.firstChild);

    var meta = el("div", { class: "receipt-meta" }, [
      el("p", { class: "label", text: r.type === "summary" ? "Summary number" : "Receipt number" }),
      el("p", { class: "number", text: r.receiptNumber }),
      el("p", { class: "label", text: "Issued" }),
      el("p", { text: r.issuedDate ? R.formatDate(r.issuedDate) : "" })
    ]);
    article.appendChild(el("header", { class: "receipt-top" }, [orgBlock, meta]));
    article.appendChild(el("h3", { class: "receipt-title", text: r.title }));

    var donor = el("div", null, [el("h4", { text: "Received from" }), el("p", { class: "donor-name", text: r.donor.name })]);
    if (r.donor.address) donor.appendChild(el("p", { text: r.donor.address }));
    if (r.donor.email) donor.appendChild(el("p", { text: r.donor.email }));
    var right = el("div");
    if (r.type === "single") {
      var g0 = r.gifts[0];
      right.appendChild(el("h4", { text: "Date of contribution" }));
      right.appendChild(el("p", { text: R.formatDate(g0.date) }));
    } else {
      right.appendChild(el("h4", { text: "Tax year" }));
      right.appendChild(el("p", { text: String(r.year) }));
    }
    article.appendChild(el("div", { class: "receipt-parties" }, [donor, right]));

    if (r.type === "single") {
      var g = r.gifts[0];
      var dl = el("dl", { class: "detail-list" });
      function add(label, value) {
        dl.appendChild(el("dt", { text: label }));
        dl.appendChild(el("dd", { text: value }));
      }
      if (g.kind === "cash") {
        add("Amount", R.formatMoney(g.amountCents));
        add("Received by", g.typeLabel);
      } else {
        add("Donated property", g.description);
        add("Gift type", "Non-cash goods or property");
      }
      if (g.fund) add("Fund or designation", g.fund);
      if (g.memo) add("Memo", g.memo);
      article.appendChild(el("p", { class: "gift-line", text: "Thank you for your generous contribution to " + (org.name || "our organization") + "." }));
      article.appendChild(dl);
    } else {
      var anyReturn = r.gifts.some(function (x) { return x.benefitFmvCents > 0 || x.religiousBenefits; });
      var anyFund = r.gifts.some(function (x) { return x.fund || x.memo; });
      var head = ["Date", "Receipt no.", "Gift", "Amount", "Description"];
      if (anyReturn) head.push("Goods or services in return");
      if (anyFund) head.push("Fund / memo");
      var thead = el("thead", null, [el("tr", null, head.map(function (h) {
        return el("th", { scope: "col", class: h === "Amount" ? "num" : "", text: h });
      }))]);
      var tbody = el("tbody", null, r.gifts.map(function (x) {
        var cells = [
          el("td", { class: "nowrap", text: R.formatDate(x.date) }),
          el("td", { class: "nowrap", text: x.receiptNumber }),
          el("td", { text: x.kind === "noncash" ? "Non-cash" : x.typeLabel }),
          el("td", { class: "num", text: x.kind === "cash" ? R.formatMoney(x.amountCents) : "—" }),
          el("td", { text: giftDescriptionCell(x) })
        ];
        if (anyReturn) cells.push(el("td", { text: returnCell(x) }));
        if (anyFund) cells.push(el("td", { text: [x.fund, x.memo].filter(Boolean).join("; ") }));
        return el("tr", null, cells);
      }));
      var t = r.totals;
      var footCells = [
        el("td", { colspan: "3", text: "Total cash, check, and card contributions" }),
        el("td", { class: "num", text: R.formatMoney(t.paidCents) }),
        el("td", { text: t.noncashCount ? t.noncashCount + (t.noncashCount === 1 ? " non-cash gift" : " non-cash gifts") : "" })
      ];
      if (anyReturn) footCells.push(el("td", { text: t.benefitCents ? "Goods or services value " + R.formatMoney(t.benefitCents) + "; deductible " + R.formatMoney(t.deductibleCents) : "" }));
      if (anyFund) footCells.push(el("td"));
      var tfoot = el("tfoot", null, [el("tr", null, footCells)]);
      article.appendChild(el("p", { class: "gift-line", text: "Thank you for your generous support of " + (org.name || "our organization") + " during " + r.year + "." }));
      article.appendChild(el("div", { class: "table-scroll-screen" }, [el("table", null, [thead, tbody, tfoot])]));
    }

    article.appendChild(renderStatements(r.statements));

    var signerName = [org.signer, org.signerTitle].filter(Boolean).join(", ");
    article.appendChild(el("div", { class: "signature" }, [
      el("div", null, [
        el("div", { class: "sig-line" }),
        el("p", { class: "sig-caption", text: "Authorized signature" + (signerName ? ": " + signerName : "") })
      ]),
      el("div", null, [
        el("div", { class: "sig-line" }),
        el("p", { class: "sig-caption", text: "Date signed" })
      ])
    ]));

    article.appendChild(el("p", { class: "receipt-disclaimer", text: R.DISCLAIMER }));
    return article;
  }

  function renderReceipts() {
    var box = $("receipts");
    box.textContent = "";
    if (!state.receipts.length) {
      box.appendChild(el("div", { class: "empty no-print", id: "empty-state" }, [
        el("p", null, [el("strong", { text: "No receipts yet." })]),
        el("p", null, ["Fill in a single receipt, or open ", el("em", { text: "CSV batch import" }), " and choose ", el("em", { text: "Load sample CSV" }), " to see how it works."])
      ]));
      $("output-actions").hidden = true;
      $("output-count").textContent = "";
      return;
    }
    state.receipts.forEach(function (r) { box.appendChild(renderReceipt(r)); });
    $("output-actions").hidden = false;
    $("output-count").textContent = state.receipts.length + (state.receipts.length === 1 ? " receipt" : " receipts");
    $("output-heading").scrollIntoView({ block: "start" });
  }

  $("print-btn").addEventListener("click", function () { window.print(); });

  $("export-log").addEventListener("click", function () {
    if (!state.receipts.length) return;
    download(state.logName, csv.toCsv(R.receiptLogRows(state.receipts)));
    $("output-status").textContent = "Receipt log downloaded as " + state.logName + ".";
  });

  $("clear-output").addEventListener("click", function () {
    state.receipts = [];
    renderReceipts();
    $("output-status").textContent = "Receipts cleared.";
  });

  // ---------- init ----------

  loadOrg();
  syncGiftType();
  $("s-issued").value = todayIso();
  $("b-issued").value = todayIso();
  if (!$("s-date").value) $("s-date").value = todayIso();
})();
