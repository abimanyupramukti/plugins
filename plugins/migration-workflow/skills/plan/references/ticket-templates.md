# Ticket templates

The rules are tracker-agnostic. Linear specifics are in `tracker-linear.md`.

## Map issue
```markdown
**Destination:** <paragraph from the plan file>

## Notes
Decision tickets (children of this issue) are worked with grilling + domain modeling.
Execution follows the item workflow; execution tickets sit in milestones, blocked by decision tickets, and are not children of this map.
Plan file: <link>. Glossary: <link>.

Standing rules:
- <rule> — <ADR link>

## Decisions so far
- <ticket>: <one-line gist> (<record or findings link>)

## Not yet specified (fog)
- <unknown> — graduates when <ticket> closes

## Out of scope
- <item>
```

Refresh "Decisions so far" whenever a decision ticket closes: a map whose decisions stop at week one makes every reader dig through closed tickets.

## Decision tickets (children of the map)

**Audit** (counting work an agent can do alone):
```markdown
## Goal
<what to count and compare>
## Facts
- <starting numbers, if any>
## Output
A document on this ticket; feeds <grilling ticket>.
```

**Research** (answered from primary sources):
```markdown
## Question
<one question>
## Output
A research document on this ticket: options with primary sources, what each costs, and a recommendation for <ticket>.
```

**Grilling** (answered in a session with the user):
```markdown
## Question
<one question>
## Facts
- <counts and links from the audit>
```

## Execution tickets (steps 3–6, in the item's milestone)
Title: `<Item> Step <N> <Name>: <short scope>`
```markdown
## Goal
<one paragraph. Step 4 ends with "No call sites change.">
## Notes
- Each PR states Tier A or Tier B.
- Item workflow step <N> · Audit: <link>, section <name>
```

## Closing a ticket
- **Decision ticket:** one resolution comment starting `Decided YYYY-MM-DD.`, then status Done.
  - Research tickets put "Findings: <link>" and "Not verified: …" first.
  - Add any new terms to the Glossary.
  - A decision that spans items becomes an ADR.
- **Audit ticket:** the document plus a one-line "Audit published: <link>" comment, then Done.
- **Execution ticket:** Done when its PR stack has merged.
  - Keep the item's living plan comment accurate while that's pending.
