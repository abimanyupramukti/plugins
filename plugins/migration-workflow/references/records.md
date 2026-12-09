# Record formats

## Decision record (resolution comment)
```markdown
Decided YYYY-MM-DD.
- <rule> → <action> (Tier A/B)
- <rule> → <action>
Re-bucketed under these rules: <counts>. Owner list: <link>. (`#PR`)
```

A research ticket starts with `## Resolution`, then `Findings: <link>`, the bullets, `Recommendation for <ticket>`, and `Not verified: …`.

## ADR (a decision that spans items)
```markdown
**Status:** Accepted, YYYY-MM-DD (<source ticket>)
## Context
## Decision
1. …
## Consequences
```

## Living plan comment (one per item, edited in place)
```markdown
Plan decided YYYY-MM-DD, updated YYYY-MM-DD.
- Slicing: one PR per consumer slice; Tier A and Tier B separate commits, Tier B second.
- Order: <smallest consumer first …>
- Verification: <fixture test + verify command + evidence rule>
- <Topic> (YYYY-MM-DD): <decision>, `#PR`

| # | Slice | PR | Tiers | State |
|---|---|---|---|---|
| 1 | <scope> | `#123` | A | merged |
| 2 | <scope> | `#124` | A+B | open |

Pre-existing breaks fixed separately: `#125` (<one line>).
Map: <fixture path>
```

The comment is the single source of truth for the item's state:
- Update the table instead of writing progress paragraphs.
- Propose the edit to the user before saving it, then ask `Save it` / `Change something` with the question tool when the agent has one; otherwise as one numbered message, and wait.

## Update one-liner
`Update YYYY-MM-DD: <fact that changed>; earlier comments citing <old> mean the same work.`

Use this for facts like a moved PR number. Don't use it to amend a plan; edit the plan comment instead.

## Automation log (one per migration, edited in place)
The single index of choices `migration-workflow:automate` made on the user's behalf. It doesn't replace the records above: a decision still gets its `Decided` comment, a slice still gets its living-plan row. Each log row points at that record.

```markdown
# Automation log: <migration>
Started YYYY-MM-DD, scope <slice|item|migration> <target>. Updated YYYY-MM-DD.

| # | Date | Item / step | Question | Options | Chosen | Why | Revert | Record | Review |
|---|---|---|---|---|---|---|---|---|---|
| 1 | YYYY-MM-DD | Palette / slice Profile | Inventory OK? | ok / reclassify | ok (42 A, 3 B, 2 deferred) | every site classified | — | `#123` | pending |
| 2 | YYYY-MM-DD | Palette / step 3 | `#F5F5F7` off-source | map / drop / defer | map → `surfaceSecondary` (ΔE00 1.2) | within the near rule; decider, high | revert the Tier B commit in `#124` | owner list, row 7 | owner-pending |
```

- **Why** names who decided (session or decider) and, from the decider, its confidence. Rows with low confidence go first in the end-of-run summary.
- **Review** is one of `pending`, `owner-pending`, `accepted` or `reverted`. The user (or the owner, for `owner-pending`) edits it; automate only writes `pending` and `owner-pending`.
- One row per stop. A slice usually adds two: the inventory OK and the commit/PR.
