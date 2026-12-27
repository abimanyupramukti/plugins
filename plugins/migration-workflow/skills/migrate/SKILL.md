---
name: migrate
description: >-
  Moves a charted migration's call sites one stacked PR at a time: inventories
  and tiers the sites, proves Tier A with fixtures and Tier B with
  before/after evidence, verifies, reviews, commits and opens the PR, and
  finally deletes the old API once nothing calls it. Use for "next slice",
  "commit this slice", restacking slice PRs, or the final sweep; the new API
  must exist first (prepare).
---

# Migrating call sites

A **slice** is one stacked PR: one scope (a package, a feature, or one legacy API inside the app) moved onto the destination, smallest consumer first. The loop below stops twice for the user to decide; everything between is yours. Once nothing calls the legacy API, the item's last PR deletes it (§Deleting the old API).

Before starting, read the plan file, the item's living plan comment and the profile (`../../references/profiles/<kind>.md`), each once. With no plan file, use `migration-workflow:plan` first. `../../references/item-steps.md` says which step this is and what blocks it.

## Orchestration
- **You are the manager**, the `lead` role (standard tier): you decide, build, verify, render the evidence, talk to the user and write PR text. Subagents do the inventory, edits, evidence mocks and owner-list file (`../../references/roles.md`). A slice of a few sites in a few files you do yourself, with the same steps, stops and review.
- **Route by step and tier.** The inventory goes to `slice-inventory` (standard, read-only), since its tiers route everything after it. After the inventory OK, Tier A sites go to `tier-a-worker` (fast) and Tier B sites (edits plus evidence mocks) to `tier-b-worker` (standard), after Tier A, since its patch sits on top.
- **Work in a loop.** Workers edit, you verify, and failures go back to the worker whose patch caused them, until verify passes. Each tier is one wave: Tier A passes verify before Tier B starts, so a Tier A fix never changes the state the Tier B patch sits on. You are the only one who builds, so agents don't compete for the machine and each result is one you saw yourself. The owner-list file can be written while workers edit.

## Time budget
State an estimate for the slice before step 3, for example "inventory 10 min, edits 15, verify 5". Give the verify-fix loop a budget and, when it's exceeded, stop and report what's left and why: an unbounded loop turns a 5-minute round into hours. Report wall-clock time at each stop.

## The loop
1. **Branch.** `references/shipping.md` §Branch: fetch, confirm the parent's origin tip, create with `--no-track`, run `stack-preflight`.
2. **Inventory** (read-only). Cover every legacy API the profile lists in this scope. For each site, record the action and tier from the fixture (`../../references/action-legend.md`), real screen or feature names (grep callers), whether it's never shown (with evidence: no callers, every caller overrides it, server-driven) and whether a fixture row exists. Save the full table to scratch; show the user a condensed one.

   **STOP: wait for OK.** Ask `OK, go on` / `Reclassify sites` / `Stop here`, and wait. When automating, see `migration-workflow:automate`.
3. **Baseline.** Run the verify command on the untouched branch to know the pre-existing failures.
4. **Patches.** Keep one cumulative patch per future commit in scratch: Tier A; Tier B (only if any sites exist); the mechanical follow-up the profile names, such as replacing a soft-deprecated API. Commit them later with `git apply --cached`, so a file with hunks for several commits splits cleanly.
5. **Evidence** (Tier B only), per `references/evidence-kit.md`: one before/after per changed value, from the worker's scratch mock of the most descriptive real component. You render the mocks and run `pixdiff.py` on each pair; one that doesn't build, or differs in more than the changed value, goes back to `tier-b-worker`. Downscale the renders before reading them and read each one once. Never-visible and server-driven sites get a PR note instead of a mock.
6. **Fixture rows.** Add rows only for pairs the fixture doesn't already cover, and run the fixture test with the verify command in step 7.
7. **Verify** with `references/verify.md`: the plan's verify command, once per tier, continuing after errors, plus any Tier A proof the profile names that the command doesn't cover. Group the failures by cause and send them to the worker whose patch caused them, with the errors, then verify again. A failure that survives two fixes goes to one debugging agent on the strong tier with everything tried so far; only that agent may build for itself, while no other agent edits. If it can't fix it either, stop and report what fails, what was tried and what is left. When verify passes, grep the scope for leftovers and give each a reason.
8. **Review.** The single review gate for every migration PR; `migration-workflow:prepare` step 4 and §Deleting the old API run it too. Use the skills on the plan file's **Review skills** line.
   - Style review on the diff: fix every FAIL, at most two passes.
   - Correctness review, pinned to the right base, or it reviews someone else's diff. For a stacked slice that is the **previous slice's branch**; for the stack's first slice or an unstacked PR, `origin/<base branch>`.
   - **Review the final diff, not a draft.** Any change after the style passes, including correctness fixes, means running both reviews again.
   - Don't fix pre-existing bugs on lines you only touched; list them in the PR's notes.
   - Write the results as one line for the report and the PR's Evidence section: `Review: style <n> pass(es), <k> FAILs fixed; correctness vs <base>: <each finding, fixed or noted>`.
9. **Owner list.** Add the off-source and deferred values to the item's owner list (`../../references/owner-sync.md`), pointing to existing rows instead of repeating them.
10. **Report:** inventory counts, patches, verify results with time taken, review results, open questions, wall-clock time.

    **STOP: wait for "commit".** Ask `Commit and ship this slice` / `Change something first` / `Stop here`, and wait. Then ship it (§Shipping). When automating, see `migration-workflow:automate`.

## Unmatched values
When a value has no exact or near source match, triage it in scratch, never in the shipped module (`references/triage.md`). Ask before adding anything to the destination, presenting all candidates in one batch, each with proposed folder, name, nearest entry and distance. When automating, `migration-workflow:automate` never adds.

## Scope discipline
- **One scope per branch.** Propose the smallest single-scope branch first: a wide branch that wires everything or covers several kinds can't be reviewed or reverted in parts.
- **Keep the new module standalone** until its first consumer slice wires it in.
- **Leave alone, note in the PR:** dead code and always-true availability checks; existing bugs on touched lines (breaks found on the base branch get their own PR to it); possibly unused imports; anything the plan defers (dynamic or dark variants, IB, server-driven values). Revert the generator's unrelated rewrites.
- **Leave hand sweeps for last.** Fix missing imports, prefix cleanups and leftover call sites at the end by turning on the compiler flag or check that finds them all, driven from its error log.

## Deleting the old API
Once the fixture covers every legacy row and nothing outside the module calls the legacy API except deferred rows, one PR removes what the item replaced. Turn on the final-sweep flag or check the plan names and drive the fixes from its error log (`references/verify.md` §Final sweep loop): you run the loop with its fixer scripts, and `tier-a-worker` edits what the scripts can't fix. Deferred values the owner hasn't answered block this step. After verify, run the review gate (step 8) against `origin/<base branch>`: this PR isn't stacked. *Done when* the legacy API is gone, the final sweep passes, and the PR merges with the review results in its Evidence section.

## Shipping
Commit only after the user says "commit" for this slice (`migration-workflow:automate` is the one exception); picking `Commit and ship this slice` counts as "commit" for this slice only. A plan or an earlier "go ahead" is not a commit instruction. `references/shipping.md` covers branch, commits, the stacked PR with its title and body, `pr-lint` and restacking; read it before the first commit. **No review, no commit:** the Review step must have run on the final diff.

## Token economy
Read `references/token-economy.md` once per session: it gives the cheaper way to handle renders, tracker fetches and build logs, and the shell traps.
