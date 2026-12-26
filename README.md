# Donation Receipt Generator

A free, offline donation receipt generator for small nonprofits, churches, youth groups, and booster clubs.

Open the page, enter your organization's details once, and generate print-ready receipts with standard U.S. IRS written acknowledgment and quid pro quo wording. Everything runs in your browser. No data is uploaded, tracked, or stored on a server.

**Live site:** [coreymcdaniel.github.io/donation-receipt-generator](https://coreymcdaniel.github.io/donation-receipt-generator/)
**Pages:** [Generator](https://coreymcdaniel.github.io/donation-receipt-generator/) · [Contributors](https://coreymcdaniel.github.io/donation-receipt-generator/contributors.html) · [Contact & Tool Requests](https://coreymcdaniel.github.io/donation-receipt-generator/contact.html)

## Features

- **Single receipt mode** — Create one cash, check, card, online, payroll, or non-cash donation receipt in seconds.
- **CSV batch import** — Upload or paste a CSV file, preview and validate every row, and generate individual receipts for all valid gifts at once.
- **Consolidated year-end summaries** — Group each donor's annual gifts into one year-end summary listing every gift's date, amount or description, and deductible total.
- **Optional organization logo** — Upload a PNG, JPG, or SVG logo; it is resized locally on a canvas, saved only in your browser, and printed cleanly on every receipt.
- **Automatic IRS wording** — Includes written acknowledgment wording for gifts of $250 or more and all non-cash gifts, quid pro quo fair-market-value math when goods or services are provided, and intangible religious benefits support.
- **Light & dark glass interface + crisp white print/PDF** — Switch between dark and light electric-blue glass themes from the top-right toggle; printed receipts and PDFs always render on clean white paper with ink-friendly rules.
- **Receipt log CSV export** — Download a CSV log of every generated receipt with its assigned receipt number for your organization's records.

## Quick start

1. Open [the live tool](https://coreymcdaniel.github.io/donation-receipt-generator/) (or open `index.html` locally in any modern browser — no build step required).
2. Fill in **Organization details** (saved only in your browser's `localStorage`, with a one-click **Clear saved org info** button for shared computers).
3. Enter a single donation or switch to **CSV batch import** and click **Load sample CSV** to try it out.
4. Click **Generate receipt(s)**, then **Print / Save as PDF** or **Export receipt log (CSV)**.

## Tests

Unit tests use Node's built-in test runner with zero external dependencies:

```sh
node --test
# or
npm test
```

They cover CSV parsing (quoted fields, escaped quotes, BOM, errors), amount and date parsing, validation, the $250 acknowledgment threshold, quid pro quo disclosure and deductible math, non-cash gifts, receipt numbering, year-end grouping and totals, and the receipt log export.

## Project layout

```
index.html              Main receipt generator app
contributors.html       Open-source contributors page
contact.html            Contact form, tool requests, and other nonprofit tools
css/styles.css          Dark/light glass screen styles and print styles
js/theme.js             Light/dark theme toggle with localStorage persistence
js/csv.js               CSV parser and writer
js/receipts.js          Validation, IRS wording, numbering, year-end grouping, receipt log
js/app.js               Page behavior and optional client-side logo handling
js/sample.js            Bundled copy of the sample CSV
sample-donations.csv    Sample donations
sitemap.xml             Search engine sitemap
robots.txt              Crawler rules
tests/                  Unit tests (node --test)
docs/                   Screenshots
```

## Have an idea for another free nonprofit tool?

We want to grow a small, practical menu of free, privacy-first browser tools for nonprofits and community groups — things like pledge trackers, volunteer hour logs, in-kind donation checklists, or grant calendars.

- **Nonprofits & organizers:** Send your idea through the [Contact & Tool Requests page](https://coreymcdaniel.github.io/donation-receipt-generator/contact.html) or comment on our [GitHub ideas discussion](https://github.com/coreymcdaniel/donation-receipt-generator/issues).
- **Developers:** Pull requests and new tool ideas are always welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and our [Contributors page](https://coreymcdaniel.github.io/donation-receipt-generator/contributors.html).

## Other useful nonprofit tools

- [Nonprofit Funding & Philanthropy Directory](https://coreymcdaniel.github.io/philanthropy/) — U.S. and international charity registries, donor guides, Form 990 notes, and tax-deductible giving checklists.
- [Invoice Lint](https://coreymcdaniel.github.io/invoice-lint/) — Free browser-based invoice compliance checker.
- [Property Turnover Checklist](https://coreymcdaniel.github.io/property-turnover-checklist/) — Offline-ready inspection and repair checklist for community spaces and facilities.
- [A11y Motion Kit](https://coreymcdaniel.github.io/a11y-motion-kit/) — Accessible, reduced-motion-safe UI transitions for nonprofit websites.

## Privacy

Everything runs in your browser. The app makes no network requests after the page loads, and donation data is never uploaded or stored. Organization details (and an optional logo) are saved only in your browser's local storage, and **Clear saved org info** deletes them. On a shared computer, clear them when you are done.

## Disclaimer

This tool is for recordkeeping convenience and is not tax, legal, or financial advice. It follows general U.S. federal rules for written acknowledgments and disclosure statements. Rules can change, and some gifts (vehicles, securities, property over $5,000, donor-advised funds, and others) have extra requirements. Consult a qualified tax advisor for complex gifts, and check current IRS guidance.

For background on donor records, see [Keeping records for tax-deductible giving](https://coreymcdaniel.github.io/philanthropy/guides/keeping-records-for-tax-deductible-giving.html).

## License

[MIT](LICENSE) © 2026 Corey McDaniel · [coreymcdaniel.com](https://coreymcdaniel.com)
