# SourceFlow 2.0 delivery record

[Product brief](https://app.notion.com/p/SourceFlow-2-0-Can-you-trust-what-you-copy-43f9803cfc86807bb153ff0487bdb666) · [Prototype](https://www.figma.com/proto/gSvqbKjxkPnWJktVYhABGq/SourceFlow-2.0-%E2%80%94-Review-and-recover-missing-files?node-id=2-170&p=f&scaling=min-zoom&content-scaling=fixed&page-id=2%3A2&starting-point-node-id=2%3A170) · [Public Linear document](https://linear.app/sourceflow-prusty/document/sourceflow-20-github-import-recovery-72ca19f43549)

The question behind this release was whether to stop a developer every time a download fails. The answer depends on what the missing file controls. The developer can judge whether a file matters to the question. The extension must still enforce its own limits.

| Linear issue | Decision and acceptance check | Status |
| --- | --- | --- |
| SOU-2 · Reproduce the omission | Compare the preview after a failed read with the preview after a deliberate exclusion. The old version showed the same result in both cases. [Baseline](baseline.json) | Done |
| SOU-3 · Review the import | Show missing paths separately from exclusions. Continuing must preserve the warning when the prompt leaves the panel, even across multiple parts. [Recovery cases](../frontend/test/results.json) | Done |
| SOU-4 · Retry only missing paths | Keep successful downloads. Fetch the missing rule from the same commit and check its contents after pasting. If recovery fails, keep the decision visible. [Browser checks](Verification.md) | Done |
| SOU-5 · Test the decision with developers | Compare both versions with five participants. Watch the first copy before offering a hint. [Study plan](Pilot.md) | Backlog |

## Two details that changed the implementation

**A retry can mix versions.** If the default branch moves while the developer is reading the warning, a new copy of the missing file might disagree with the rest of the project. The [importer](../frontend/src/core/github.ts) keeps the original commit for the retry.

**The clipboard is the handoff.** A warning visible only in Chrome disappears when someone pastes the prompt into another tool. The [regression test](../frontend/test/recovery.cjs) checks each part for the missing path and rejects a false claim of completeness.

## Next decision

Keep the interruption for further testing if at least four of five participants recover the rule before copying and at most one retries an intentional exclusion. Compare time on clean imports separately. These are decision criteria for a small pilot. No participant outcomes have been recorded.
