# Release review · SourceFlow 2.0

**Decision** — Ready to show as a beta and review in a pull request. Keep the general release open until developers have tried it. No production or usage data was collected.

## Observed results

| Check | Evidence |
| --- | --- |
| Local build | TypeScript, production build and lint passed. The extension was loaded from the compiled directory. |
| Automated tests | Ten Vitest checks cover the production worker, archive filtering, Markdown formatting, URL validation, cancellation, API throttling and size limits. [Twelve recovery scenarios](../frontend/test/results.json) use React, a simulated message channel, a real worker script and controlled responses. |
| Native Chrome | Chrome for Testing 139.0.7258.154, Windows, temporary profile. Checked the registered action behavior. A test-only click listener invoked the native side-panel API, then the driver operated the separate 360 × 720 panel. A manual toolbar-icon click was not part of this check. |
| Failed download | In the orders fixture, the first request for the rule fails. The preview waits. Keyboard focus reaches Retry. Enter retries and the resulting clipboard includes the rule. |
| Persistent failure | Retry fails again. Continuing produces a different clipboard payload with the missing path. Reload restores the partial state. Start Over clears the session. |
| Exclusion and total failure | The real worker filters a file using root rules. With no downloads the panel offers no copy action. |
| Local drag and drop | Chrome received a temporary directory of 112 text files, an environment file and a root ignore file. The tree contained 111 numbered files. The ignored text file and environment file were absent. The root rules file also appears. |
| GitHub network | An earlier full live run resolved octocat/Hello-World at 7fd1a60, fetched the tree and README, and passed clipboard, restore and reset checks. The final rerun after the archive fix hit GitHub’s API limit. The panel showed the reset time. With fixed metadata, Chrome fetched the live README and verified the paste. |
| Offline demo | All five scenario paths passed in Chrome using the standalone HTML file. |
| Figma | Eight screens and 16 click connections. Exercised both retry outcomes, both partial paths, deliberate exclusion, total failure, copy confirmation and return paths. This walkthrough simulates copying. Smart Mode and settings are outside the design study. |
| Dependencies | npm audit reported zero known findings in the extension after the dependency update. This check covers the installed dependency graph at audit time. |

## Reproduce the browser test

Build the extension first. In a separate test environment, install `puppeteer-core@24.16.2` next to [the browser test](../qa/side-panel.cjs) with `npm install --prefix qa --no-save --ignore-scripts puppeteer-core@24.16.2`. Set `SOURCEFLOW_CHROME` to a Chrome for Testing executable that supports unpacked extensions, then run `node qa/side-panel.cjs`. It uses headless Chrome and writes screenshots to `qa/evidence/`. The script creates and removes its own synthetic files. Use a test machine with an empty clipboard.

By default the GitHub scenarios inject only the network responses in the test page. The worker, renderer, native storage, copy and paste are real. Set `LIVE=1` to include a public read of octocat/Hello-World. If metadata is unavailable, the separately labelled fallback supplies the known commit and tree and still requires a live raw download. Only the full online path prints `LIVE PASSED`.

## Before a wider release

1. Run the [comparative pilot](Pilot.md). Record confusion and abandoned tasks as well as successful recoveries. Do not infer retention or assistant accuracy from technical tests.
2. Check current stable Chrome on a second machine, including opening via the toolbar, screen-reader navigation and multiple windows sharing a session. Exercise a large repository near the storage limit.
3. Expand ignore-rule coverage before promising Git parity. Verify path handling, large single files and inline secrets separately. The preview is an aid to review.
