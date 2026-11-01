---
name: decision-log
description: >-
  Use when designing a new project or feature with the user and its choices
  need to be settled and recorded — "let's design X", "grill me on this",
  "what should we decide before building", "write down that we decided…",
  "change decision N", "we're no longer doing X" — or when the user changes
  their mind about something already agreed, asks what was decided, or a later
  task needs the agreed rules. Runs the interview, then keeps
  .context/DECISIONS.md (current decisions only) and .context/decision-log.md
  (append-only history).
---

# Decision log

Projects here are built decision-first: settle choices with the user, write
them down once, and let every later session, brief and agent read the same
answers. Two files, both in the project's git-ignored `.context/` (see
project-workflow:context-folder):

- `DECISIONS.md` holds only what is true **now**. It stays short, because every
  session and every agent brief reads it.
- `decision-log.md` holds the history: every change, dated, with why. It is
  append-only and read only when someone asks how a decision came about.

## 1. Interview

When the choices aren't settled yet:

- If `mattpocock-skills:grilling` (or another grilling skill) is available,
  load it and run the interview through it. Otherwise: ask in rounds, only the
  questions whose prerequisites are settled, each with a recommended answer,
  worded so "yes" accepts it.
- Ask through the question tool (AskUserQuestion in Claude Code) whenever the
  question has 2–4 clear options. Use plain text only for open questions or
  when the tool isn't available.
- Look up facts yourself (files, hardware, docs, what a library supports). Ask
  the user only for decisions. Record checked facts with their source.
- Before writing, read the existing `DECISIONS.md`, the project's
  `CLAUDE.md`/`AGENTS.md` and its memories, so new decisions don't contradict
  old ones silently.

## 2. DECISIONS.md

Match the project's size and voice. A small project gets one line per
decision. A larger one gets grouped tables. Use the language and wording rules
already in the project's docs; otherwise plain, short sentences with the
choice in bold.

```markdown
# <Project> – decisions

<One-line purpose. Guiding rule, if there is one.>

## <Area>

| ID | Decision | Choice |
|---|---|---|
| D1 | Who enters | **Everyone**, on their own phone. |
| D2 | Identity | **Personal link per person**; no passwords. |

## Facts checked
- <fact> (<source or how it was checked>, <date>)

## Still needed
- <open item, and from whom>
```

A small project can skip the tables:

```markdown
- D1 **Everyone orders on their own phone.**
- D2 **Personal link per person**; no passwords.
```

- IDs are stable and never reused. A new decision takes the next free ID.
- **Change a decision with a single Edit to its row.** Never rewrite the whole
  file: that costs tokens and risks clobbering other rows.
- After a change, fix other rows, "Facts checked" and "Still needed" lines
  that repeat the old value, each with its own one-row Edit.
- A decision that no longer applies is removed from `DECISIONS.md` (its history
  stays in the log).
- When a decision has a plan or brief, link it from the row:
  `Plan: plans/2026-10-31-<topic>.md`.
- No strike-throughs and no "changed by" chains in this file. The current
  wording is the only wording.

## 3. decision-log.md

Append one line per change at the end. Never edit earlier lines.

```markdown
2026-10-29 D1 added: everyone records on their own phone. Why: <reason>.
2026-10-31 D12 changed: anyone starts a handover → only the holder or a manager. Why: <reason>.
2026-11-02 D7 removed: rooms replaced by places (D49). Why: <reason>.
```

Use the user's words for "why" when they gave one. If they gave none, ask once
in the same round; if still none, write `Why: not given.`

## 4. After recording

- Tell the user which IDs were added, changed or removed (one line each).
- If a decision is a rule that code must keep, offer project-workflow:enforce-feedback
  to turn it into a CLAUDE.md rule plus a check.
- Briefs for coding agents cite decisions by ID (project-workflow:agent-brief).
