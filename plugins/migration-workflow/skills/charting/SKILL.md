---
name: charting
description: >-
  Use when starting a codebase migration that will span many PRs — moving to a
  design system or new tokens, replacing UI components, swapping a networking
  layer, adopting a code style, UIKit to SwiftUI, or any "replace the old API
  everywhere" effort — or when an existing migration has no plan file yet, or
  when the user asks to plan, chart, scope, or set up tickets for such a
  migration.
---

# Charting a migration

Charting turns "we should migrate X" into a **map** a fresh session can execute: a destination, one source of truth, ordered items, the decisions still open, and a compact **plan file**. Implementation never starts in the charting session. It ends with a handoff.

Charting is the `planner` role: a main session on the largest model (`../item-workflow/references/roles.md`).

If a plan file already exists for this migration, you're past charting: use `migration-workflow:item-workflow`.

## The red line

Every migration charted here keeps these. They are not up for renegotiation per project; the profile and plan file only fill in how.

1. **Destination + one source of truth.** Figma, an API contract, a style guide, a spec. When code and source disagree, the source wins and the change is accepted as Tier B.
2. **Items × six steps:** Audit → Decide → Owner sync → Add → Migrate → Delete old API (see `migration-workflow:item-workflow`).
3. **Tiers.**
   - **Tier A**: no observable change, proven mechanically.
   - **Tier B**: an intended change, with before/after evidence the owner reviews.
   - They never share a commit.
4. **Migration map**: old → new → tier, kept as a test fixture in the repo.
5. **Slice loop with a stop for OK** after the inventory (`migration-workflow:slice`). Under `migration-workflow:autopilot`, the stop becomes a logged Autopilot log row; it is never skipped silently.
6. **One scope per branch**, smallest consumer first, stacked PRs (`migration-workflow:shipping`).
7. **Final sweep by a compiler flag or automated check**, never a hand sweep.
8. **Decision records + one living plan**, edited in place.

## Steps

### 1. Grill the destination
Run it as `mattpocock-skills:grilling` with `mattpocock-skills:domain-modeling` when available: one round at a time, only questions whose prerequisites are settled, a recommended answer on each. Ask each round through the question tool when there is one, since a decision written as a paragraph gets skimmed or answered half-way; fall back to grilling's prose rounds only without a question tool.

Settle each of these:
- **Destination**: what "done" looks like, in one paragraph.
- **Source of truth**: which artifact owns values, and what owns names. For example: Figma owns values, code word order owns names.
- **Kind profile**: pick one from `../slice/references/profiles/`. If none fits, copy the closest one and mark it *unproven*.
- **Items**: the ordered list, one per milestone. Order them by dependency, so foundations come before what consumes them.
- **Owner**: who answers owner sync (design team, backend team, the team as a whole), and through which channel.
- **Tracker**: where the map and tickets live. If it's Linear, read `references/tracker-linear.md`.
- **Out of scope**: anything that sounds adjacent but isn't part of this.

Done when every field of `references/plan-file-template.md` has an answer or is explicitly listed as **fog**: known unknowns, each owned by a decision ticket.

### 2. Audit fan-out
Spawn one `auditor` per item (`../item-workflow/references/roles.md`): read-only, smallest model. It returns the document; you attach it.

Each audit counts every use of the item by API and package, and lists:
- source values
- code values
- **drift**: the same name resolving to different values
- **off-source values**: values the code uses that the source doesn't define

Each audit produces one self-contained document attached to its audit ticket. Approximate counts are fine; step 1 of each item refines them.

### 3. Build the tracker structure
Use `references/ticket-templates.md`.
- **One map issue** holding the destination, standing rules, decisions so far, fog and out of scope.
- **Decision tickets as the map's children**: one question each, labelled audit, research or grilling.
- **Execution tickets "<Item> Step N <Name>"** for steps 3–6, in the item's milestone. They are not children of the map. Link them with blocks/blocked-by following the blocking pattern in `migration-workflow:item-workflow`.
- **A Glossary document** for the terms the migration introduces, plus ADR documents for cross-item decisions.

Show the user the full ticket list before creating anything. Rebuilding a tracker because the shape was wrong has cost whole days before.

### 4. Write the plan file
Fill `references/plan-file-template.md` as one tracker document. Keep it **under 6 KB**: every implementation session reads it in full, so every line costs every session. It holds facts and pointers, never progress. Progress lives in each item's living plan comment.

Show the draft to the user before posting it.

### 5. Hand off
End the session with the handoff. Implementation runs in a **fresh session** that reads only the plan file, so the charting context (rejected options, audit dumps) doesn't steer it.

Give the user:
- the plan-file link
- the first item to start
- the line to paste: "Use `migration-workflow:item-workflow` on <item>; plan file: <link>."

## Writing for the tracker
- **Self-contained.** Write everything a reader needs into the tracker itself. Point only at tracker items, public URLs, and repo paths or branches that exist on the remote. Local scratch (`.context/`, `/tmp`, workspace names) dies with the machine, so a doc that cites it is broken the day it's written.
- **Edit in place.** When a decided plan changes, rewrite the original comment and mark it "updated <date>". Stacked amendment comments make every later reader reconcile them.
- **Plain formatting.** Use standard numbered lists: no circled digits, no arrows standing in for words.
