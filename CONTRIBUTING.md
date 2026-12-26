# Contributing

Thanks for your interest in improving the Donation Receipt Generator. Bug reports, fixes, accessibility improvements, and clearer wording are all welcome.

## Getting started

1. Fork the repository and clone your fork.
2. Open `index.html` in a browser, or serve the folder with `python3 -m http.server 8000`.
3. Make your change.
4. Run the tests:

   ```sh
   node --test
   ```

5. Open a pull request that explains what changed and why. If it fixes an issue, mention it (for example, "Closes #3").

## Guidelines

- Keep the app dependency-free and offline. Do not add external scripts, fonts, CDNs, analytics, or network requests.
- Keep donor data out of storage. Only organization details are saved in the browser.
- Keep receipt wording factual and tied to published IRS guidance. Please link the source when you change acknowledgment or disclosure text.
- Keep the layout usable by keyboard and on small screens, with visible focus styles and readable contrast.
- Add or update tests for changes to CSV parsing, validation, or receipt wording.
- Do not include real donor names, addresses, or other personal information in issues, tests, or sample files. Use example data such as `example.org` addresses.

## Reporting a problem

Please open an issue with the steps to reproduce it, what you expected, and what happened. If a CSV causes a problem, include a few rows with made-up donor details.
