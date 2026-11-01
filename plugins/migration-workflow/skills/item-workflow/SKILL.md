---
name: item-workflow
description: >-
  Use when continuing a charted migration's bookkeeping or planning — after a
  migration PR merges (update the living plan, slice status and tracker
  statuses), when the owner or design team answers a rename or owner list
  (record the answers), or when working an audit, decision, owner-sync,
  add-to-module or delete-old-API step of an item (design system, typography,
  components, networking, style, SwiftUI). "What's next?" for a migration goes
  to migration-workflow:start, which routes here.
---

# Item workflow

A migration is a list of **items**: one foundation area each, such as palette, typography, a component family, an endpoint group, or a screen family. Every item runs the same six steps. This skill drives an item through them and keeps the records honest. A single step-5 PR is `migration-workflow:slice`; committing and opening PRs is `migration-workflow:shipping`.

## Start of every session
1. Read the **plan file** once. It holds the destination, profile, owner and project facts. Note its **Review skills** line: those are the style and correctness reviews the Review step runs.
2. Read the item's **living plan comment** once, by id.
3. Read the migration-map **fixture** from the repo rather than the tracker copy. The fixture is current; the tracker copy isn't backfilled.

If the plan file is missing, stop and use `migration-workflow:charting`.

Then read the profile the plan names: `../slice/references/profiles/<kind>.md`.

## The six steps
Each step has a completion criterion. Stop at it.

1. **Audit.** Count every use of the item by API and package, compare source values with code values, and list drift and off-source values. *Done when* the audit document is attached to its ticket and every API the legacy surface exposes appears in it with a count.
2. **Decide.** Grill each open question with the user through the question tool (`mattpocock-skills:grilling` + `mattpocock-skills:domain-modeling`). If an advisor tool is available, consult it before you record each decision. *Done when* each decision ticket has a `Decided YYYY-MM-DD.` comment, new terms are in the Glossary, and cross-item decisions are ADRs. On autopilot, see `migration-workflow:autopilot`.
3. **Owner sync.** Send the owner the rename list (source names → code word order) and the **owner list** (off-source values, each awaiting map / add / drop). See `references/owner-sync.md`. *Done when* the owner has answered and the answers are recorded on the ticket. Until then, off-source values stay exactly where they are. On autopilot, see `migration-workflow:autopilot`.
4. **Add.** One additive PR puts the new API in the destination module, with value tests against the source. No call site changes in this step. After verify and before shipping, run the review gate below. *Done when* the PR merges with the review results in its Evidence section.
5. **Migrate.** Sliced into stacked PRs, smallest consumer first, one scope per branch. Each slice runs `migration-workflow:slice`. *Done when* the fixture covers every legacy row and nothing outside the module calls the legacy API except the deferred rows.
6. **Delete old API.** Remove what the item replaced once nothing calls it. After verify and before shipping, run the review gate below. *Done when* the legacy API is gone, the final sweep (compiler flag or automated check) passes, and the PR merges with the review results in its Evidence section.

**Review gate (steps 4 and 6).** Run the Review step exactly as `migration-workflow:slice` step 8 defines it: style review on the diff, fix every FAIL, at most two passes; then a correctness review. These PRs aren't stacked, so the correctness-review base is `origin/<base branch>`. Re-run both after any change made after the style passes, including correctness fixes. A step-4 PR has shipped with only a style review of a draft, and a later review found a real bug.

**Who does what** (`references/roles.md`). Steps 1, 4 and 6 are mechanical: hand step 1 to `auditor` and steps 4 and 6 to `tier-a-worker`, both on the smallest model, and spot-check what comes back. You run the review gate for steps 4 and 6 yourself, on the combined diff. Steps 2 and 3 stay in the main session, since they need the question tool and the owner. Step 2 runs as `planner` on the largest model; the other steps and record-keeping run as `lead` on a mid-size model.

### Blocking pattern
- Step 3 is blocked by the item's grilling tickets.
- Step 4 is blocked only by the decisions that change *which* tokens or APIs exist or how they're spelled, and by the module skeleton.
- Step 5 is blocked by step 4 and by the mapping decisions (legacy values, off-source values, the adoption rule).
- Step 6 is blocked by step 5 and step 3: off-source values block deletion until the owner answers.

## Tiers
- **Tier A**: no observable change. Proven mechanically by the fixture, a contract test or the compiler, never by eye.
- **Tier B**: an intended change. Shown with before/after evidence that the owner reviews.

They share a PR but never a commit, and Tier B always comes second so it can be reverted alone. Every PR says which tiers it contains. The profile defines what "observable" and "near" mean for its kind. `references/action-legend.md` lists every action (Map, Rename, Snap, Drift, Owner list, Deferred, Delete, Out of scope) with its tier.

## Scope discipline
- **One scope per branch.** Propose the smallest single-scope branch first. Wide branches that wire everything or cover several kinds at once have been discarded wholesale.
- **Keep the new module standalone** until its first consumer slice wires it in.
- **Leave dead code and pre-existing bugs alone**, and note them in the PR. Breaks you find on the base branch get their own PR to the base branch.
- **Leave hand sweeps for last.** Missing imports, prefix cleanups and leftover call sites are done at the end by turning on the compiler flag or check that finds them all (for example, member import visibility), with fixes driven from the error log.

## Records
See `references/records.md` for the formats.
- **Living plan comment**, one per item: decisions, order, verification, and a **slice status table** (one row per slice: PR, tier, state). Edit it in place and mark it "updated <date>". Propose the edit to the user before saving it. On autopilot, see `migration-workflow:autopilot`.
- **Tracker sync** at the end of every slice or decision:
  - Close or advance the ticket.
  - Refresh the slice status row.
  - Add the decision to the map's "Decisions so far".

  Statuses that lag the work make the tracker lie to the next session.
- **Ask before adding to the destination.** Any new token, colour, API or catalog entry needs the user's OK and a decision record. Collect the candidates and present them in one batch. On autopilot, see `migration-workflow:autopilot`.
