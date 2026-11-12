---
name: start
description: >-
  Use when someone asks to begin, kick off or continue a codebase migration in
  one brief sentence without naming a migration-workflow skill — "migrate our
  networking to async/await", "move the app to the design system", "start the
  palette migration", "we need to get off the old fonts", "where do I begin
  with the SwiftUI migration?", "what's next for the migration?" — including
  when it's unclear whether a plan already exists. Works out the migration
  kind and its current state, drafts defaults from the code, explains the
  path, and hands over to the right migration-workflow skill.
---

# Starting a migration

The other migration-workflow skills assume you already know where you stand. This one is the front door. It takes one sentence, works out **what kind of migration** this is and **how far along** it is, drafts what it can from the code, and hands over to the skill that does the work. It doesn't chart, slice or ship by itself.

## 1. Classify the sentence
Pick the kind profile from `../slice/references/profiles/`:
- `design-tokens`: colours, fonts, spacing, shadows moving onto a design system
- `ui-components`: legacy views or controls replaced by new components
- `networking`: an old service or client layer swapped for a new one
- `code-style`: a style guide or lint rule adopted across the codebase
- `uikit-to-swiftui`: screens rewritten in SwiftUI

From the sentence, also guess the **destination** (what "done" looks like) and the likely **source of truth** (Figma, an API contract, a style guide). If no profile fits, say that charting will copy the closest one and mark it *unproven*.

A sentence that names two kinds ("tokens and components") is two migrations. Say so, and offer to start with the foundation one, because items that consume tokens depend on the tokens.

## 2. Detect the state
The plan file decides the path. Look for these:
1. **A migration-map fixture** in the repo: grep for the fixture the profile describes (for example `MigrationMap`, `migration-map`, `migrationMap`, a test that asserts old → new rows).
2. **The plan file**: a document titled `Migration plan: <name>`, or a link to one, in repo docs, in `.context/`, or in the tracker if a tracker tool is available.
3. If you find no plan file, **ask** the user for its link, or for confirmation that none exists yet.

A fixture without a plan file means someone started without charting. Treat it as "no plan file" and pass the fixture's path to charting as a finding.

## 3a. No plan file → draft, then charting
Do a **bounded scan**: about 10 minutes, read-only, following the `auditor` brief (`../item-workflow/references/roles/auditor.md`) but only for the legacy surface the profile lists. For a large repo, hand it to the `auditor` role (`../item-workflow/references/roles.md`). Approximate counts are fine. Charting's audit fan-out refines them.

Draft these, each in one or two lines:
- **Destination**
- **Source of truth**: who owns values, and who owns names
- **Profile**
- **Candidate items**, in dependency order, with rough counts by API
- **Out of scope**: the adjacent things the sentence didn't ask for

Then hand over to `migration-workflow:charting`. The drafts become the **first option** of each grilling question, so the user confirms or corrects instead of starting from a blank page. They're defaults, not decisions. Charting still asks every question.

Charting is the `planner` role, on the largest model. If this session runs on a smaller model, say so and give the line to start one, since a session can't change its own model:
`claude --agent migration-workflow:planner`, then paste the drafts with "Use `migration-workflow:charting`".

## 3b. Plan file exists → route
Read the plan file once. For each item in its Items table, read the living plan comment. The **current step** is the first step that isn't done **and** can go ahead now (`migration-workflow:item-workflow` § The six steps and § Blocking pattern).

A step that only waits for the owner can't go ahead now, so look past it. Owner sync that has been sent but not answered blocks only step 6, so step 5 can still go on. Pick the first item that has a current step. When every remaining step is waiting for the owner, say that, and say who it's waiting for.

Then name the wait in the route, for example: "Owner sync is waiting for design since 2026-10-03; this blocks only step 6." Otherwise a user who only sees "next: Settings slice" doesn't know an answer is still due.

| Current step | Hand to |
|---|---|
| 1 Audit, 2 Decide, 3 Owner sync (not sent yet, or answers arrived to record), 4 Add, 6 Delete old API | `migration-workflow:item-workflow` |
| 5 Migrate (next slice) | `migration-workflow:slice` |
| A slice is reported and waiting for "commit" | `migration-workflow:shipping` |

Step 2 is the `planner` role, and the other steps are `lead` (`../item-workflow/references/roles.md`). Point out a mismatch with the session's model the same way as above.

## 4. Explain the path
Briefly, so the user can take it in at a glance:
- the six item steps, in a single line
- where this migration is: item, step, and the last merged slice
- what happens next, and what the user will be asked to decide

The user asked for guidance, so this is the part they read. Don't recite the red line or the skills' rules; the next skill applies them.

## 5. Offer autopilot, once
Only when a plan file exists, end with one question (through the question tool when available):
- **Continue manually**: the next skill stops for the usual OKs.
- **Turn on autopilot** with a scope (`slice`, `item` or `migration`): `migration-workflow:autopilot` keeps going, decides at each stop, and logs every choice for review.

Ask once. If the user picks manual, don't offer it again this session. Autopilot can't chart, so don't offer it in 3a.

## Done when
The user has:
- the route, with the reason in one line
- the drafts (when charting)
- the line to paste or run next, for example "Use `migration-workflow:slice` on the Profile screens; plan file: <link>."
