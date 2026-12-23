# When the missing file is the answer

**Product decision** · Ask for a decision only when a GitHub download fails. Retry the missing paths at the same revision. Keep a warning in the prompt if the developer continues without them.

## What happened

A developer is checking why a shipped order is still open. The data is in `order.ts`. The rule that prevents closing an order during a dispute is in `close.ts`. In the original panel the developer could copy the prompt without realising the second file had failed to load.

Four [controlled baseline cases](baseline.json) compared success, a single failed request, a deliberate exclusion and a total failure on [8c84cee](https://github.com/PrShivashish/SourceFlow/blob/8c84ceec4db5c8c0812f3829ff1e404e1977d9f3/frontend/src/App.tsx#L309-L331). The two middle cases produced identical final text. This reproduces a software problem. Its frequency among developers remains unknown.

## Who benefits

The first user is a developer handing a small repository to a coding assistant outside the editor. A warning can save a second round of debugging if the developer spots that a decision rule is absent. It also costs attention. Successful imports should require no extra confirmation.

[Repomix](https://repomix.com/guide/command-line-options) and [Gitingest](https://github.com/coderamp-labs/gitingest) document ways to select files. Our narrower question is whether a developer can distinguish an intentional exclusion from an unexpected failure. This is a documentation comparison. We did not benchmark those tools.

## The trade-off

| Option | Decision |
| --- | --- |
| Stop every incomplete import | A changelog could block an unrelated fix. Reserve this for a missing root ignore file, an incomplete tree, unsupported submodules or no usable files. |
| Show a temporary warning | It disappears before the developer pastes the prompt. |
| Require an explicit decision and preserve the warning | Chosen for this release. The developer can evaluate relevance. Keep successful reads and avoid mixing revisions. |
| Let a model decide which files matter | Defer. It adds cost and another data transfer before we know whether a simpler review works. |

## From requirement to test

- **SOU-2 · Baseline.** Reproduce a file disappearing without explanation.
- **SOU-3 · Review.** As a developer, I need to see which file is absent before copying. A failed read pauses the import. The preview distinguishes filtered files from missing ones. An approved partial prompt names the missing file even after reopening the panel. Each multipart prompt carries the warning.
- **SOU-4 · Recovery.** Retry only the unavailable paths at the original commit. If the request fails again, preserve the choice. Start Over invalidates stale results. [Test record](Verification.md)
- **SOU-5 · Discovery.** Decide whether to keep the interruption after developers try both versions.

## The change that came out of review

The first design kept a warning in the preview. Once the prompt went to the assistant, the warning disappeared. Multipart output even announced that all context had arrived. The revised version includes a missing-file notice in each part and ends with a neutral acknowledgment. A later Chrome test checked the actual pasted contents for both outcomes.

## Pilot and decision rule

Use the [moderator guide](Pilot.md) with five consenting developers who use coding assistants. Give each two comparable tasks in counterbalanced order with the baseline and candidate. Use fixtures without private code. Ask “What can the assistant see? Can you explain why this order is still open?” Avoid pointing out the failure. Observe their first action, whether they recover the required file before copying and any unnecessary retries after deliberate exclusions. Compare clean-task time separately.

Look for at least four recoveries in five attempts and at most one unnecessary retry. If developers notice the warning but fail to recover, simplify the retry action. If they miss the warning, change its placement. If clean tasks become slower, examine the added review cost before expanding scope. These are proposed thresholds. There are no participant results yet.

## A question for multi-repository tools

[CodeZero’s documented workflow](https://www.frigga.cloud/docs/code0/how-code0-works) brings together related repositories and a plan before execution. How would a developer notice that a required service was absent from the plan? Compare a plan missing a service with one where the service was deliberately excluded. Measure whether the reviewer detects the difference before approving the change. This is a research proposal, not a reported defect in CodeZero.
