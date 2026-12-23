# Can a developer tell what the assistant will see?

**SOU-5 · Study plan, awaiting participants**

Decision to make after the test — keep the interruption, revise the wording or change when it appears.

## Before the first session

Invite five developers who already use a coding assistant. Ask permission to take anonymous notes. Use sample code only. Make it clear that stopping is fine. Do not collect credentials, real prompts or private repository names.

Prepare two equivalent small fixtures on the original build and the candidate. Use the same commit for all attempts on a fixture. Fail the first read of the policy file and allow the next read. Confirm the baseline silently omits it. Hide the walkthrough's hints. The guided portfolio demo alone cannot support this comparison.

| Task | Read aloud | Keep hidden from participants |
| --- | --- | --- |
| A · Orders | “A shipped order is still open. Prepare the code you would share with an assistant to investigate.” | The closing rule checks for an unresolved dispute. Fail the first read of close.ts. |
| B · Refunds | “A returned item has been received. Prepare the code you would share to investigate why a refund is pending.” | The refund rule checks for an outstanding inspection. Fail the first read of refund.ts. |

## Run the session

Alternate which version comes first. For the first four participants rotate through baseline A then candidate B, candidate A then baseline B, baseline B then candidate A, and candidate B then baseline A. Assign the fifth sequence before testing. Record the order. Use fresh sessions between tasks and the same Smart Mode setting.

1. Ask the participant to work as usual. Give no hints about missing files. Stop when they copy, give up or reach three minutes.
2. Ask “What would the assistant have to work with?” and “What helped you decide?” Record the first action and inspect the pasted prompt for the policy file, without sending it to any model.
3. On the candidate, deliberately filter an unrelated file. Record attempts to recover it. On both versions time an ordinary successful import from the first process click to the first complete copy.
4. Ask which step, if any, felt unnecessary. Save a short anonymous observation in the log. Record abandoned attempts. Keep moderation problems separate from product failures.

## How to decide

Count recovery only if the first copy contains the actual rule. A warning alone does not count. Report each version's count out of five, paired outcomes, mistaken retries and clean-task times. A short study can reveal misunderstandings. It cannot predict retention.

Keep the candidate for further testing if at least four of five recover and no more than one unnecessarily retries a deliberate exclusion. Investigate any slower clean tasks and compare the baseline before expanding rollout. If someone saw the warning but still copied too soon, ask what they expected to happen and revise the choice first.
