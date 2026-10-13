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
- Propose the edit to the user before saving it.

## Update one-liner
`Update YYYY-MM-DD: <fact that changed>; earlier comments citing <old> mean the same work.`

Use this for facts like a moved PR number. Don't use it to amend a plan; edit the plan comment instead.
