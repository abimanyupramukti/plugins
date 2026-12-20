---
name: plan
description: >-
  Owns a migration's plan file: charts a new migration from one sentence,
  routes to the next step, and keeps the records current. Use when starting,
  scoping or continuing a migration that spans many PRs ("move the app to the
  design system", "migrate networking to async/await", "what's next for the
  migration?"), after a migration PR merges, or when the owner answers the
  rename or owner list. Implementation goes to migration-workflow:prepare and
  migration-workflow:migrate.
---

# Planning a migration

This skill owns the **plan file**, the compact document every later session reads first. Three jobs, chosen by state:

- **No plan file:** turn one sentence into drafts, chart the migration, hand off.
- **A plan file exists:** say where the migration stands and what's next.
- **Something changed** (a migration PR merged or the owner answered): update the records.

Charting and an item's Decide step run as the `planner` role (strong tier); routing and records as `lead` (standard tier) (`../../references/roles.md`). A session can't change its own model, so on a mismatch ask the user to switch it in place when their agent can (`/model` in Claude Code keeps the context, since these roles only set the model); otherwise give the line to start the right one, `claude --agent migration-workflow:planner` (or `:lead`), then paste the context.

## 1. Classify the request
Pick the kind profile from `../../references/profiles/`: `design-tokens` (colours, fonts, spacing, shadows onto a design system), `ui-components` (legacy views or controls replaced), `networking` (an old service or client layer swapped), `code-style` (a style guide or lint rule adopted), `uikit-to-swiftui` (screens rewritten in SwiftUI). If none fits, charting copies the closest one and marks it *unproven*.

From the sentence, also infer the **destination** (what "done" looks like) and the likely **source of truth** (Figma, an API contract, a style guide). A sentence naming two kinds ("tokens and components") is two migrations: say so, and offer to start with the foundation, because items that consume tokens depend on them.

## 2. Detect the state
1. **A migration-map fixture** in the repo: grep for what the profile describes (`MigrationMap`, `migration-map`, a test asserting old → new rows).
2. **The plan file**: a document titled `Migration plan: <name>`, or a link to one, in repo docs, `.context/` or the tracker.
3. Found neither? **Ask** for its link or confirmation that none exists (`No plan file yet`, with the link typed as the other answer), and wait.

A fixture without a plan file means someone started without charting: treat it as "no plan file" and pass the fixture's path to charting as a finding.

## 3. The red line
Every migration charted here keeps these. They aren't renegotiated per project; the profile and plan file only fill in how.

1. **Destination + one source of truth.** Where code and source disagree, the source wins and the change is accepted as Tier B.
2. **Items × six steps:** Audit → Decide → Owner sync → Add → Migrate → Delete old API (`../../references/item-steps.md`).
3. **Tiers.** Tier A: no observable change, proven mechanically. Tier B: an intended change, with before/after evidence the owner reviews. They never share a commit.
4. **Migration map**: old → new → tier, kept as a test fixture in the repo.
5. **Slice loop with a stop for OK** after the inventory (`migration-workflow:migrate`). Under `migration-workflow:automate`, the stop becomes a logged Automation log row; it is never skipped silently.
6. **One scope per branch**, smallest consumer first, stacked PRs.
7. **Final sweep by a compiler flag or automated check**, never a hand sweep.
8. **Decision records + one living plan**, edited in place.

## 4. No plan file: draft, then chart
Implementation never starts in this session; it ends with a handoff.

1. **Draft.** A read-only scan of about 10 minutes, following the `auditor` brief (`../../references/roles/auditor.md`), over only the legacy surface the profile lists; on a large repo hand it to the `auditor` role. Draft in a line or two each: destination, source of truth (who owns values, who owns names), profile, candidate items in dependency order with rough counts by API, out of scope. These are defaults, not decisions: each becomes the **first option** of a grilling question.
2. **Grill the destination.** Run it as `mattpocock-skills:grilling` with `mattpocock-skills:domain-modeling` when available: one round at a time, only questions whose prerequisites are settled, a recommended answer on each. Ask each round as multiple-choice questions: a decision written as a paragraph gets skimmed or answered half-way. Settle: destination, source of truth, kind profile, ordered items (foundations first), owner and channel for owner sync, tracker (Linear: `references/tracker-linear.md`), out of scope. Done when every field of `references/plan-file-template.md` is answered or listed as **fog** (a known unknown owned by a decision ticket).
3. **Audit fan-out.** One read-only `auditor` per item (fast tier) reports every use by API and package, source values, code values, **drift** (one name, different values) and **off-source values** (used by the code, absent from the source), as one self-contained document you attach to the item's audit ticket. Approximate counts are fine; each item's step 1 refines them.
4. **Tracker structure** (`references/ticket-templates.md`):
   - one map issue (destination, standing rules, decisions so far, fog, out of scope);
   - decision tickets as its children, one question each, labelled audit, research or grilling;
   - execution tickets "<Item> Step N <Name>" for steps 3–6 in the item's milestone, not children of the map, linked by the blocking pattern (`../../references/item-steps.md` §Blocking pattern);
   - a Glossary document and ADRs for cross-item decisions.

   Show the full ticket list before creating anything (a tracker in the wrong shape takes days to rebuild), then ask `Create these` / `Change the structure` / `Stop`, and wait.
5. **Write the plan file** from `references/plan-file-template.md` as one tracker document, **under 6 KB** (every session reads it in full), facts and pointers only, never progress. Show the draft before posting. When it lives only in a tracker, also save it at `.context/migration-plan.md` (git-ignored) so the PR hook can read its branch prefix and PR deny patterns; refresh that copy when those lines change.
6. **Hand off.** Implementation runs in a **fresh session** that reads only the plan file, so rejected options and audit dumps don't steer it. Give the plan-file link, the first item and the line to paste: "Use `migration-workflow:prepare` on <item>; plan file: <link>." Offer to start a new session with that line when you can; otherwise the user pastes it.

## 5. A plan file exists: route
Read the plan file once and, for each item in its Items table, the living plan comment. The **current step** is the first one not done **and** able to go ahead now (`../../references/item-steps.md`). Look past a step that only waits for the owner, and name the wait in the route ("Owner sync is waiting for design since 2026-10-03; this blocks only step 6"); otherwise a user who sees only "next: Settings slice" doesn't know an answer is due. When every remaining step waits for the owner, say so and name who.

| Current step | Hand to |
|---|---|
| 1 Audit, 2 Decide, 3 Owner sync (not sent yet), 4 Add | `migration-workflow:prepare` |
| 5 Migrate (next slice), 6 Delete old API, or a slice reported and waiting for "commit" | `migration-workflow:migrate` |
| Owner answers arrived, or a migration PR merged | §6 below, then route again |

Then explain the path briefly, the part the user reads: the six steps in one line; where the migration is (item, step, last merged slice); what happens next and what they'll be asked to decide. Don't recite the red line; the next skill applies it.

End with one question, once: **continue manually** (the next skill stops for the usual OKs) or **turn on automate** with a scope (`slice`, `item` or `migration`: `migration-workflow:automate` keeps going, decides at each stop and logs every choice). If they pick manual, don't offer again this session. Never offer without a plan file: automate doesn't chart.

## 6. Keep the records
Formats are in `../../references/records.md`.
- **Living plan comment**, one per item: decisions, order, verification, and a **slice status table** (PR, tier, state). Propose each edit before saving it. Statuses that lag the work make the tracker lie to the next session.
- **After a migration PR merges:** refresh its slice status row, close or advance its ticket, and add any decision to the map's "Decisions so far".
- **When the owner answers:** record each answer, with its date and PR, on the owner-sync ticket and in the owner list's "Already decided" section. An unanswered value stays put and blocks only step 6. Where an answer differs from an `owner-pending` Automation log row, undo what that row's Revert column says.
- **A fact that changed** (a moved PR number): the update one-liner, never an amendment comment.
- When automating, `migration-workflow:automate` says what is saved without asking.

## Writing for the tracker
- **Self-contained.** Point only at tracker items, public URLs, and repo paths or branches on the remote: local scratch (`.context/`, `/tmp`, workspace names) dies with the machine.
- **Edit in place.** Rewrite the original comment, including the living plan comment, and mark it "updated <date>": stacked amendments make every reader reconcile them.
- **Plain formatting.** Standard numbered lists: no circled digits, no arrows standing in for words.

## Done when
- **Charting:** the plan file is posted, the tracker structure exists, the user has the handoff line.
- **Routing:** the user has the route and its reason in one line, any wait named, and the line to paste next, for example "Use `migration-workflow:migrate` on the Profile screens; plan file: <link>."
- **Records:** the living plan, tracker statuses and owner list match what merged or was answered.
