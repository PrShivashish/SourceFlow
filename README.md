# <img src="docs/mark.svg" width="32" alt=""> SourceFlow 2.0

**[Launch the interactive demo →](https://source-flow-black.vercel.app/demo/)** · Five scenarios · No sign-in, installation or GitHub quota required

An order has shipped. Why can’t the buyer close it? Choose **Process Repository**, then **Retry missing files**. Look for the dispute rule in `src/close.ts`. Compare that with a file excluded on purpose.

[![Interactive demo showing a missing file and the two recovery choices](docs/screens/walkthrough.png)](https://source-flow-black.vercel.app/demo/)

The demo runs the real interface and file processor against simulated responses. [Open the live app](https://source-flow-black.vercel.app/) to use your own project.

SourceFlow turns a public GitHub repository or local folder into a Markdown prompt for a coding assistant. The Chrome side panel shows which files made it into the prompt, which you filtered out and which failed to load.

**Beta** · [Try the prototype](https://www.figma.com/proto/gSvqbKjxkPnWJktVYhABGq/SourceFlow-2.0-%E2%80%94-Review-and-recover-missing-files?node-id=2-170&p=f&scaling=min-zoom&content-scaling=fixed&page-id=2%3A2&starting-point-node-id=2%3A170) · [Product decisions](#how-i-made-the-product-decision) · [Run locally](#try-it-locally)

## What happens when one file is missing?

In [four controlled imports](docs/baseline.json), a failed download and an intentional exclusion produced identical previews. I wanted developers to catch the difference without adding a confirmation step to every successful import.

SourceFlow pauses when a download fails. Retry just the missing files at the original commit, or continue if they’re unrelated to your question. If you continue, the warning travels with the prompt.

| Review the import | Recover the file | Continue with a warning |
| --- | --- | --- |
| ![A missing file and two available choices](docs/screens/review.png) | ![All three files available after retry](docs/screens/recovered.png) | ![The copied prompt identifies the missing file](docs/screens/partial.png) |

*The working Chrome side panel at 360 × 720, using a sample orders repository.*

## How I made the product decision

| Product work | What to look for |
| --- | --- |
| [Notion · Requirements and trade-offs](https://app.notion.com/p/SourceFlow-2-0-Can-you-trust-what-you-copy-43f9803cfc86807bb153ff0487bdb666) | Why a missing changelog can be optional, while unreadable ignore rules must stop the import. |
| [Figma · Interactive prototype](https://www.figma.com/proto/gSvqbKjxkPnWJktVYhABGq/SourceFlow-2.0-%E2%80%94-Review-and-recover-missing-files?node-id=2-170&p=f&scaling=min-zoom&content-scaling=fixed&page-id=2%3A2&starting-point-node-id=2%3A170) | Choose **One file is missing**, then compare retrying with continuing. Copying is simulated in the prototype. |
| [Linear · Delivery notes](https://linear.app/sourceflow-prusty/document/sourceflow-20-github-import-recovery-72ca19f43549) | How the original failure became acceptance criteria, what passed testing and what still needs a developer pilot. |

**What changed during testing.** The first version warned developers in the preview, but the last part of a split prompt still told the assistant it had received everything. I moved the warning into every part and checked the pasted text outside the extension.

**What remains open.** Can developers spot and recover the relevant file without a hint? The [five-person study plan](docs/Pilot.md) defines how to check that and how to spot unnecessary retries. The study has yet to run.

For a GitHub-only review, see the [case study](docs/SourceFlow-2.0.md), [delivery record](docs/Delivery.md) and [test evidence](docs/Verification.md).

## Try it locally

Use Node 24 LTS and npm. From the repository root run

```sh
npm run setup
npm run lint
npm test
npm run build
node frontend/test/demo.cjs
```

- **Walkthrough** — Open `frontend/demo-output/SourceFlow-Demo.html` in Chrome. Five simulated GitHub responses let you reproduce the decisions offline. Select the first scenario, process the repository and retry. Smart Mode starts off here.
- **Extension** — In a disposable Chrome profile, open `chrome://extensions`, enable developer mode and load `frontend/dist` as an unpacked extension. Select SourceFlow in Extensions. Smart Mode starts on. Use a small public repository or a non-sensitive test folder.
- **Local processing** — The panel builds a prompt. You choose where to paste it. Smart Mode prepares an optional file-list prompt for your own assistant. Review the file names first.

## What the extension does with data

Chrome grants the extension access to GitHub’s API and raw file hosts. Public imports fetch the commit and file tree, then read up to eight files concurrently. The extension does not send your local folder or prompt to a model. Chrome session storage can retain the most recent prepared output and copy progress across the panel’s lifetime. Start Over clears it. Other windows in the same profile can share that session.

The GitHub path supports up to 1,000 blobs and declines a truncated tree or a submodule. Imports have a 2 MiB per-file and 16 MiB total size check. A large preview can exceed Chrome’s session quota. In that case, keep the panel open. The extension estimates token counts, and an individual file can exceed the chunk target.

**Review before sharing.** Default filters cover common environment files, dependency folders and binary formats. The root ignore file and custom rules support a subset of Git patterns. Nested rules, negation and every possible secret format are outside the current scope. A copy action on a single file copies that file alone. Full prompts and multipart prompts carry missing-file warnings.

[MIT license](LICENSE.md) · [Report a problem](https://github.com/PrShivashish/SourceFlow/issues)

---

<!-- project-guide -->
## Source map

[**Open live project**](https://source-flow-black.vercel.app/) · [Try the recovery demo](https://source-flow-black.vercel.app/demo/) · [Browse source](https://github.com/PrShivashish/SourceFlow/tree/main) · [Commit history](https://github.com/PrShivashish/SourceFlow/commits/main/)

Compare intentionally excluded files with failed imports in the interactive walkthrough. The design notes and QA material explain the recovery path.

<details>
<summary><strong>Follow the implementation</strong></summary>

[docs](./docs) → [qa](./qa) → [frontend](./frontend)

</details>

<!-- /project-guide -->
