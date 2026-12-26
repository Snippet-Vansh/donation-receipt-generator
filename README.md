# Donation Receipt Generator

A free, offline tool that turns a quick form or a CSV of donations into clean, print-ready donation receipts with standard U.S. IRS acknowledgment wording. It is built for small nonprofits, churches, youth groups, booster clubs, and other volunteer-run organizations that track gifts in a spreadsheet.

**Live demo:** https://coreymcd37.github.io/donation-receipt-generator/

![CSV batch import with a row-by-row preview](docs/screenshot-batch.png)

## The problem

Many small organizations record donations in a spreadsheet instead of paying for donor management software. At year end, someone has to write receipts by hand or wrestle with mail merge, and it is easy to leave out wording donors need for their records. For example:

- A donor can claim a deduction for a single gift of **$250 or more** only with a contemporaneous written acknowledgment from the organization. It should state whether the organization provided any goods or services in return.
- When a donor pays **more than $75** and receives goods or services in return (a banquet dinner, for example), the organization must give a written disclosure statement with a good faith estimate of the value of what was provided.
- For **non-cash gifts**, the acknowledgment describes the property but does not state its value. The donor determines the value.

This tool adds that wording automatically, based on each gift.

## Features

- **Organization setup** saved in your browser: name, EIN, mailing address, email, phone, signatory name and title, tax-exempt status statement, and receipt number prefix. A **Clear saved org info** button removes it from the browser.
- **Single receipt form** for one donor: cash, check, or card gifts with an amount, or non-cash gifts with a description of the property. Optional fields cover goods or services given in return and their fair market value, intangible religious benefits, receipt number, fund, and memo.
- **CSV batch import** by upload or paste, with a **Load sample CSV** button and a downloadable [sample-donations.csv](sample-donations.csv). Quoted fields, commas and line breaks inside quotes, and a UTF-8 BOM are handled. Each row is checked and shown in a preview with its errors or warnings, and rows with errors are skipped.
- **Individual receipts or consolidated year-end summaries.** Year-end summaries group a donor's gifts for each calendar year, list every gift with its date and receipt number, and total the cash gifts.
- **Automatic receipt numbering** in date order (for example, `R-2026-0001`). Numbers already in the CSV are kept.
- **Built-in acknowledgment wording:**
  - "No goods or services were provided in exchange for this contribution." when nothing was given in return.
  - Written acknowledgment wording for gifts of $250 or more and for non-cash gifts.
  - Quid pro quo disclosure when goods or services were provided, showing the total payment, the good faith estimate of their value, and the deductible portion. The formal disclosure wording is used when the payment is more than $75.
  - Non-cash wording that describes the property without a dollar value, with a reminder about IRS Form 8283.
  - The intangible religious benefits statement, when selected.
- **Print / Save as PDF** uses your browser's print dialog. A print stylesheet puts each receipt on its own letter-size page with a signature block, receipt number, and disclaimer.
- **Receipt log export** downloads a CSV of the issued receipt numbers and the gifts on each receipt.
- **Private and offline.** No accounts, servers, CDNs, fonts, trackers, or analytics. Donor information is never saved; it stays in the page until you close or reload it. Only the organization details are stored, in your browser's local storage.
- **Accessible.** Light, high-contrast design, keyboard navigation, a skip link, visible focus rings, labelled fields, status messages announced to screen readers, and support for reduced motion.

![A single quid pro quo receipt](docs/screenshot-single.png)

![A printed year-end summary](docs/screenshot-receipt.png)

## Use it

Open the [live demo](https://coreymcd37.github.io/donation-receipt-generator/), or download the repository and open `index.html` in a browser. It works directly from a folder without a web server.

1. Enter your organization details and choose **Save organization details**.
2. Fill in the **Single receipt** form, or open **CSV batch import**, load your CSV, and choose **Check rows** to review the preview.
3. For a batch, choose **One receipt per donation** or **Consolidated year-end summary per donor**, then choose **Generate receipts**.
4. Choose **Print / Save as PDF**. In the print dialog, pick your printer or **Save as PDF**.
5. Optionally, choose **Export receipt log (CSV)** to keep a list of the receipt numbers you issued.

### CSV columns

| Column | Required | Notes |
| --- | --- | --- |
| `donor_name` | Yes | Donor's full name. Put quotation marks around names that contain commas, such as `"Rivera, Ana"`. |
| `donation_date` | Yes | `YYYY-MM-DD` or `MM/DD/YYYY`. |
| `gift_type` | No | `cash`, `check`, `card`, `bank transfer`, `online`, `payroll`, or `noncash`. If blank, the row is treated as cash unless it has a description and no amount. |
| `amount` | For cash gifts | Dollars, for example `250`, `1,250.00`, or `$300.00`. Ignored on non-cash rows. |
| `description` | For non-cash gifts | What was donated. Do not include a value. |
| `donor_email` | No | Also used to tell apart donors who share a name in year-end summaries. |
| `donor_address` | No | Mailing address. |
| `goods_services_description` | No | What the donor received in return, such as "Spring banquet dinner". |
| `goods_services_fmv` | No | Good faith estimate of the fair market value of what was given in return. |
| `intangible_religious_benefits` | No | `yes` if the only benefits were intangible religious benefits. |
| `receipt_number` | No | Leave blank to number automatically. |
| `fund` | No | Fund, designation, or campaign. |
| `memo` | No | Note printed on the receipt. |

Common alternative headings are recognized too, such as `Donor`, `Name`, `Date`, `Amount`, and `Item Description`. Unrecognized columns are ignored and listed in the preview message.

## Run locally

No build step or dependencies are needed.

```sh
git clone https://github.com/coreymcd37/donation-receipt-generator.git
cd donation-receipt-generator
```

Then open `index.html` in your browser, or serve the folder:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000/
```

## Tests

The receipt rules and CSV parser are plain JavaScript modules that run in the browser and in Node.js. The tests use the built-in Node.js test runner (Node.js 18 or newer):

```sh
node --test
# or
npm test
```

They cover CSV parsing (quoted fields, escaped quotes, BOM, errors), amount and date parsing, validation, the $250 acknowledgment threshold, quid pro quo disclosure and deductible math, non-cash gifts, receipt numbering, year-end grouping and totals, and the receipt log export.

## Project layout

```
index.html              App page
css/styles.css          Screen and print styles
js/csv.js               CSV parser and writer
js/receipts.js          Validation, IRS wording, numbering, year-end grouping, receipt log
js/app.js               Page behavior
js/sample.js            Bundled copy of the sample CSV
sample-donations.csv    Sample donations
tests/                  Unit tests (node --test)
docs/                   Screenshots
```

## Privacy

Everything runs in your browser. The app makes no network requests after the page loads, and donation data is never uploaded or stored. Organization details are saved only in your browser's local storage, and **Clear saved org info** deletes them. On a shared computer, clear them when you are done.

## Disclaimer

This tool is for recordkeeping convenience and is not tax, legal, or financial advice. It follows general U.S. federal rules for written acknowledgments and disclosure statements. Rules can change, and some gifts (vehicles, securities, property over $5,000, donor-advised funds, and others) have extra requirements. Consult a qualified tax advisor for complex gifts, and check current IRS guidance.

For background on donor records, see [Keeping records for tax-deductible giving](https://coreymcd37.github.io/philanthropy/guides/keeping-records-for-tax-deductible-giving.html).

## Contributing

Bug reports and improvements are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 Corey McDaniel · [coreymcdaniel.com](https://coreymcdaniel.com)
