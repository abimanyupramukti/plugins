---
name: plan
description: >-
  Owns a migration's plan file: charts a new migration from one sentence,
  routes to the next step, and keeps the records current. Use when starting,
  scoping or continuing a migration that spans many PRs ("move the app to the
  design system", "migrate networking to async/await", "what's next for the
  migration?"), after a migration PR merges, or when the owner answers the
  rename or owner list.
---

# Planning a migration

This skill owns the **plan file**: the compact document every later session reads first. It does three jobs, picked by the state you find:

- **No plan file:** turn one sentence into drafts, then chart the migration and hand off.
- **A plan file exists:** say where the migration stands and what's next.
- **Something changed:** a migration PR merged or the owner answered, so the records need updating.

Charting and an item's Decide step run as the `planner` role, on the largest model; routing and records run as `lead`, on a mid-size model (`../../references/roles.md`). A session can't change its own model, so on a mismatch ask the user to switch it in place when their agent can (`/model` in Claude Code keeps the context, since these roles only set the model); otherwise give the line to start the right one: `claude --agent migration-workflow:planner` (or `:lead`), then paste the context.

## 1. Classify the request
Pick the kind profile from `../../references/profiles/`: `design-tokens` (colours, fonts, spacing, shadows onto a design system), `ui-components` (legacy views or controls replaced), `networking` (an old service or client layer swapped), `code-style` (a style guide or lint rule adopted), `uikit-to-swiftui` (screens rewritten in SwiftUI). If none fits, charting copies the closest one and marks it *unproven*.

From the sentence, also guess the **destination** (what "done" looks like) and the likely **source of truth** (Figma, an API contract, a style guide). A sentence that names two kinds ("tokens and components") is two migrations: say so, and offer to start with the foundation, because items that consume tokens depend on them.

## 2. Detect the state
1. **A migration-map fixture** in the repo: grep for what the profile describes (`MigrationMap`, `migration-map`, a test asserting old → new rows).
2. **The plan file**: a document titled `Migration plan: <name>`, or a link to one, in repo docs, in `.context/`, or in the tracker.
3. Found neither? **Ask** for its link, or for confirmation that none exists yet: with the question tool when the agent has one (`No plan file yet`, with the link typed as the other answer); otherwise in one short message, and wait.

A fixture without a plan file means someone started without charting: treat it as "no plan file" and pass the fixture's path to charting as a finding.

## 3. The red line
Every migration charted here keeps these. They aren't renegotiated per project; the profile and plan file only fill in how.

1. **Destination + one source of truth.** When code and source disagree, the source wins and the change is accepted as Tier B.
2. **Items × six steps:** Audit → Decide → Owner sync → Add → Migrate → Delete old API (`../../references/item-steps.md`).
3. **Tiers.** Tier A: no observable change, proven mechanically. Tier B: an intended change, with before/after evidence the owner reviews. They never share a commit.
4. **Migration map**: old → new → tier, kept as a test fixture in the repo.
5. **Slice loop with a stop for OK** after the inventory (`migration-workflow:migrate`). Under `migration-workflow:automate`, the stop becomes a logged Automation log row; it is never skipped silently.
6. **One scope per branch**, smallest consumer first, stacked PRs.
7. **Final sweep by a compiler flag or automated check**, never a hand sweep.
8. **Decision records + one living plan**, edited in place.

## 4. No plan file: draft, then chart
Implementation never starts in this session; it ends with a handoff.

1. **Draft.** A bounded scan, about 10 minutes, read-only, following the `auditor` brief (`../../references/roles/auditor.md`) for the legacy surface the profile lists only; on a large repo hand it to the `auditor` role. Draft in a line or two each: destination, source of truth (who owns values, who owns names), profile, candidate items in dependency order with rough counts by API, out of scope. They're defaults, not decisions: each becomes the **first option** of a grilling question.
2. **Grill the destination.** Run it as `mattpocock-skills:grilling` with `mattpocock-skills:domain-modeling` when available: one round at a time, only questions whose prerequisites are settled, a recommended answer on each. Ask each round through the question tool when there is one, since a decision written as a paragraph gets skimmed or answered half-way; fall back to grilling's prose rounds only without a question tool. Settle: destination, source of truth, kind profile, ordered items (foundations first), owner and channel for owner sync, tracker (Linear: `references/tracker-linear.md`), out of scope. Done when every field of `references/plan-file-template.md` has an answer or is listed as **fog** (a known unknown owned by a decision ticket).
3. **Audit fan-out.** One `auditor` per item (read-only, smallest model): every use by API and package, source values, code values, **drift** (one name, different values) and **off-source values** (used by the code, absent from the source). Each returns one self-contained document; you attach it to its audit ticket. Approximate counts are fine; each item's step 1 refines them.
4. **Tracker structure** (`references/ticket-templates.md`): one map issue (destination, standing rules, decisions so far, fog, out of scope); decision tickets as its children, one question each, labelled audit, research or grilling; execution tickets "<Item> Step N <Name>" for steps 3–6 in the item's milestone, not children of the map, linked by the blocking pattern (`../../references/item-steps.md` §Blocking pattern); a Glossary document and ADRs for cross-item decisions. Show the full ticket list before creating anything, because a tracker built in the wrong shape takes days to rebuild. Then ask `Create these` / `Change the structure` / `Stop` with the question tool when the agent has one; otherwise as one numbered message, and wait.
5. **Write the plan file** from `references/plan-file-template.md` as one tracker document, **under 6 KB**: every session reads it in full. Facts and pointers only, never progress. Show the draft before posting it, with the show-to-user tool when the agent has one (`send_to_user` in T3 Code); otherwise print it in the reply. When it lives only in a tracker, also save it at `.context/migration-plan.md` (git-ignored), so the PR hook can read its branch prefix and PR deny patterns; refresh that copy when those lines change.
6. **Hand off.** Implementation runs in a **fresh session** that reads only the plan file, so rejected options and audit dumps don't steer it. Give the plan-file link, the first item, and the line to paste: "Use `migration-workflow:prepare` on <item>; plan file: <link>." When the agent can start a new session (a new thread in T3 Code), offer to start it with that line; otherwise the user pastes it.

## 5. A plan file exists: route
Read the plan file once and, for each item in its Items table, the living plan comment. The **current step** is the first step that isn't done **and** can go ahead now (`../../references/item-steps.md`). Look past a step that only waits for the owner, and name the wait in the route ("Owner sync is waiting for design since 2026-10-03; this blocks only step 6"), or a user who only sees "next: Settings slice" doesn't know an answer is due. When every remaining step waits for the owner, say that and who it waits for.

| Current step | Hand to |
|---|---|
| 1 Audit, 2 Decide, 3 Owner sync (not sent yet), 4 Add | `migration-workflow:prepare` |
| 5 Migrate (next slice), 6 Delete old API, or a slice reported and waiting for "commit" | `migration-workflow:migrate` |
| Owner answers arrived, or a migration PR merged | §6 below, then route again |

Then explain the path briefly, since this is the part the user reads: the six steps in one line; where the migration is (item, step, last merged slice); what happens next and what they'll be asked to decide. Don't recite the red line; the next skill applies it.

End with one question, once, through the question tool when available: **continue manually** (the next skill stops for the usual OKs) or **turn on automate** with a scope (`slice`, `item` or `migration`: `migration-workflow:automate` keeps going, decides at each stop and logs every choice). If they pick manual, don't offer it again this session. Never offer it without a plan file: automate doesn't chart.

## 6. Keep the records
Formats are in `../../references/records.md`.
- **Living plan comment**, one per item: decisions, order, verification, and a **slice status table** (PR, tier, state). Edit it in place and mark it "updated <date>"; propose the edit before saving it. Statuses that lag the work make the tracker lie to the next session.
- **After a migration PR merges:** refresh its slice status row, close or advance its ticket, and add any decision to the map's "Decisions so far".
- **When the owner answers:** record each answer on the owner-sync ticket and in the owner list's "Already decided" section, with its date and PR. A value still unanswered stays exactly where it is and blocks only step 6. Where an answer differs from an `owner-pending` Automation log row, undo what that row's Revert column says.
- **A fact that changed** (a moved PR number): the update one-liner, never an amendment comment.
- When automating, see `migration-workflow:automate` for what is saved without asking.

## Writing for the tracker
- **Self-contained.** Point only at tracker items, public URLs, and repo paths or branches that exist on the remote. Local scratch (`.context/`, `/tmp`, workspace names) dies with the machine.
- **Edit in place.** Rewrite the original comment and mark it "updated <date>"; stacked amendments make every reader reconcile them.
- **Plain formatting.** Standard numbered lists: no circled digits, no arrows standing in for words.

## Done when
- **Charting:** the plan file is posted, the tracker structure exists, and the user has the handoff line.
- **Routing:** the user has the route with its reason in one line, any wait named, and the line to paste next, for example "Use `migration-workflow:migrate` on the Profile screens; plan file: <link>."
- **Records:** the living plan, the tracker statuses and the owner list match what merged or was answered.
