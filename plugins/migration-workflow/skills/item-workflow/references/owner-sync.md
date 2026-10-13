# Owner sync (step 3)

The owner is whoever owns the source of truth: the design team, a backend team, or the team as a whole for code style. They aren't engineers on this migration, so write for them.

## Rename list
| Source name | Code name | Why |
|---|---|---|
| <as in the source> | <code word order> | <one line> |

The source gets renamed to match the code's word order; the code doesn't follow the source.

## Owner list
The values the code uses that the source doesn't define. Group them so the owner answers once per group where possible.

```markdown
For each value, or once for a whole group, please pick one:
- **Map**: use the suggested existing entry instead.
- **Add**: add it to the source as a new entry (suggest a name).
- **Drop**: it shouldn't exist; we'll replace it with <nearest>.

<one-paragraph plain-language explanation of the distance measure, e.g. "ΔE below 1 is invisible, 2–3.5 is visible side by side, above 5 is clearly a different colour">

## Answer once for a group
| Group | Values | Sites | Suggestion | Answer |

## Values
| Value | Sites | Where it's used (screen / feature) | Nearest | Distance | Answer |

## Already decided
- <YYYY-MM-DD> <value>: <decision> (`#PR`)
```

## Rules
- **Give context, not bare values.** For each value, give the real component and screen, found by grepping callers. A bare swatch with a nearest-value suggestion isn't enough to decide on.
- **Don't ask twice.** A value already on the list gets a pointer to its row, not a new question.
- **Keep one list per item.** Each slice adds to it, and a newer version replaces the old one. The old one keeps a "Superseded by <link>; record answers there" banner.
- **Record the answers** on the ticket and in the "Already decided" section, each with its date and PR.
