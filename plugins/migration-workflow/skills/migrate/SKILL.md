---
name: migrate
description: >-
  Moves a charted migration's call sites one stacked PR at a time: inventories
  and tiers the sites, proves Tier A with fixtures and Tier B with
  before/after evidence, verifies, commits and opens the PR, and finally
  deletes the old API once nothing calls it. Use for "next slice", "migrate
  the Profile package", restacking slice PRs, or the final sweep.
---

# Migrating call sites

A **slice** is one stacked PR: one scope (a package, a feature, or one legacy API inside the app) moved onto the destination, smallest consumer first. The loop below has two hard stops where the user decides; everything between them is yours. When nothing calls the legacy API any more, the item's last PR deletes it (§Deleting the old API).

Before starting, read the plan file, the item's living plan comment and the profile (`../../references/profiles/<kind>.md`), each once. With no plan file there's nothing to migrate against: use `migration-workflow:plan` first. The step this belongs to, and what blocks it, is in `../../references/item-steps.md`.

## Orchestration
- **You are the manager**, the `lead` role on a mid-size model: you decide, talk to the user and write PR text. Detail subagents on cheaper models do the inventory, edits, builds, evidence and owner-list file (`../../references/roles.md`).
- **Route by step and tier.** The inventory goes to `slice-inventory` (mid-size, read-only), since its tiers route everything after it. After the inventory OK, Tier A sites go to `tier-a-worker` (smallest) and Tier B sites, edits plus evidence, to `tier-b-worker` (mid-size). Run Tier B after Tier A, since its patch sits on top.
- **Spot-check every subagent claim** with grep, the diff or a file read before relaying it, because whatever you relay ends up in the PR body.
- **Run independent subagents in parallel**, for example evidence and the owner-list file. Builds need **one simulator per agent**: parallel builds on one simulator produce spurious failures.
- **A subagent that stalls twice moves up one model size**, once, with the same brief (`../../references/roles.md` §Stalls). If that stalls too, or it was already mid-size, take it over. Don't relaunch a third time.

## Time budget
State an estimate for the slice before step 3, for example "inventory 10 min, edits 15, verify 5". Give every build-fix loop a budget, and when a loop passes it, stop and report what's left and why instead of grinding: an unbounded loop turns a 5-minute round into hours. Report wall-clock time at each stop.

## The loop
Track these steps in the task list when the agent has one, as your own tracking only; otherwise follow the step numbers.

1. **Branch.** `references/shipping.md` §Branch: fetch, confirm the parent's origin tip, create with `--no-track`, run `stack-preflight`.
2. **Inventory** (read-only). Cover every legacy API the profile lists in this scope. For each site, record the action and tier from the fixture (`../../references/action-legend.md`), real screen or feature names found by grepping callers, whether it's never shown (with evidence: no callers, every caller overrides it, server-driven), and whether a fixture row exists. Save the full table to scratch and show the user a condensed one.

   **STOP: wait for OK.** Ask `OK, go on` / `Reclassify sites` / `Stop here` with the question tool when the agent has one; otherwise as one numbered message, and wait. When automating, see `migration-workflow:automate`.
3. **Baseline.** Run the verify command on the untouched branch, so failures that were already there are known.
4. **Patches.** Keep one cumulative patch per future commit in scratch: Tier A; Tier B (only if any sites exist); mechanical follow-up the profile names, such as replacing a soft-deprecated API. Commit them later with `git apply --cached`, so a file holding several commits' hunks splits cleanly.
5. **Evidence** (Tier B only), per `references/evidence-kit.md`: one before/after per changed value, from a scratch mock of the most descriptive real component. Never-visible and server-driven sites get a PR note instead of a mock.
6. **Fixture rows.** Add rows only for pairs the fixture doesn't already cover, then run the fixture test.
7. **Verify** with `references/verify.md`: the plan's verify command, once, continuing after errors. Grep the scope for leftovers and give each one a reason.
8. **Review.** The one review gate for every migration PR; `migration-workflow:prepare` step 4 and §Deleting the old API run it too. Use the skills on the plan file's **Review skills** line.
   - Style review on the diff: fix every FAIL, at most two passes.
   - Correctness review, pinned to the right base, because a review against the wrong range reviews someone else's diff: for a stacked slice, the **previous slice's branch** (or `origin/<base branch>` for the first slice of a stack); for an unstacked PR, `origin/<base branch>`.
   - **Review the final diff, not a draft.** Any change after the style passes, including correctness fixes, means running both reviews again.
   - Pre-existing bugs on lines you only touched go in the PR's notes, unfixed.
   - Write the results as one line for the report and the PR's Evidence section: `Review: style <n> pass(es), <k> FAILs fixed; correctness vs <base>: <each finding, fixed or noted>`.
9. **Owner list.** Add the off-source and deferred values to the item's owner list (`../../references/owner-sync.md`). Point to existing rows instead of repeating them.
10. **Report:** inventory counts, patches, verify results with time taken, review results, open questions, wall-clock time.

    **STOP: wait for "commit".** Ask `Commit and ship this slice` / `Change something first` / `Stop here` with the question tool when the agent has one; otherwise as one numbered message, and wait. Then ship it (§Shipping). When automating, see `migration-workflow:automate`.

## Unmatched values
When a value has no exact or near source match, triage it in scratch, never in the shipped module (`references/triage.md`). Ask before adding anything to the destination: present all candidates in one batch, each with the proposed folder, name, nearest entry and distance. When automating, see `migration-workflow:automate`: it never adds.

## Scope discipline
- **One scope per branch.** Propose the smallest single-scope branch first. A wide branch that wires everything or covers several kinds at once can't be reviewed or reverted in parts.
- **Keep the new module standalone** until its first consumer slice wires it in.
- **Leave alone, note in the PR:** dead code and always-true availability checks; existing bugs on touched lines (breaks found on the base branch get their own PR to it); imports that may now be unused; anything the plan defers (dynamic or dark variants, IB, server-driven values). Revert the generator's unrelated rewrites.
- **Leave hand sweeps for last.** Missing imports, prefix cleanups and leftover call sites are fixed at the end by turning on the compiler flag or check that finds them all, driven from the error log.

## Deleting the old API
Once the fixture covers every legacy row and nothing outside the module calls the legacy API except deferred rows, one PR removes what the item replaced. Turn on the final-sweep flag or check the plan names and drive the fixes from its error log (`references/verify.md` §Final sweep loop), handing the edits to `tier-a-worker`. Deferred values the owner hasn't answered block this step. After verify, run the review gate (step 8) against `origin/<base branch>`, since this PR isn't stacked. *Done when* the legacy API is gone, the final sweep passes, and the PR merges with the review results in its Evidence section.

## Shipping
Commit only after the user says "commit" for this slice; picking `Commit and ship this slice` counts as "commit" for this slice only. A plan or an earlier "go ahead" is not a commit instruction. Branch, commits, the stacked PR, its title and body, `pr-lint` and restacking are in `references/shipping.md`; read it before the first commit. **No review, no commit:** the Review step must have run on the final diff.

## Token economy
Read `references/token-economy.md` once per session. In short: downscale images before reading them, read each render once, read the fixture instead of the tracker copy, and filter build logs down to the errors.
