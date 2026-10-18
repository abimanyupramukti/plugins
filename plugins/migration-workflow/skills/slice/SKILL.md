---
name: slice
description: >-
  Use when doing one PR's worth of a charted migration — moving a package,
  feature or legacy API's call sites (hex literals, legacy colour/font/spacing
  APIs, old service calls) onto the new design system, component or service,
  including inventorying and classifying the sites first ("next slice",
  "migrate the Settings screens next"), adding entries to the destination
  module, making Tier B before/after snapshots or Tier A fixture proof for a
  migration PR, or verifying a migration change.
---

# One migration slice

A **slice** is one stacked PR: one scope (a package, a feature, or one legacy API inside the app) moved onto the destination. Smallest consumer first. The loop below has two hard stops where the user decides. Everything between them is yours.

Before starting, read the plan file, the item's living plan comment and the profile (`references/profiles/<kind>.md`). Each once, as `migration-workflow:item-workflow` describes.

## Orchestration
- **You are the manager.** You decide, talk to the user, and write PR text. You are the `lead` role, on a mid-size model. Detail subagents on cheaper models do the inventory, edits, builds, evidence and owner-list file.
- **Route by step and tier** through the roles in `../item-workflow/references/roles.md`. The inventory goes to `slice-inventory` (mid-size, read-only), since its tiers route everything after it. After the inventory OK, Tier A sites go to `tier-a-worker` (smallest) and Tier B sites, edits plus evidence, to `tier-b-worker` (mid-size). Run Tier B after Tier A, since its patch sits on top.
- **Spot-check every subagent claim** with grep, the diff or a file read before relaying it. Unchecked counts and component names have reached PR bodies wrong before.
- **Run independent subagents in parallel**, for example evidence and the owner-list file. Builds need **one simulator per agent**: parallel builds on one simulator produce spurious failures.
- **A subagent that stalls twice moves up one model size**, once, with the same brief (`../item-workflow/references/roles.md` § Stalls). If that stalls too, or it was already mid-size, take it over. Don't relaunch a third time.

## Time budget
State an estimate for the slice before step 3, for example "inventory 10 min, edits 15, verify 5".
- **Budget for every build-fix loop.** When a loop passes its budget, stop and report what's left and why instead of grinding. Grinding has turned 5-minute rounds into multi-hour runs.
- **Report wall-clock time** at each stop.

## The loop
1. **Branch.** Use `migration-workflow:shipping` § Branch: fetch, confirm the parent's origin tip, create with `--no-track`, and run `stack-preflight`.
2. **Inventory** (read-only). Cover every legacy API the profile lists in this scope. For each site, record:
   - the action and tier from the fixture
   - real screen or feature names, found by grepping callers
   - whether it's never shown, with evidence (no callers, every caller overrides it, server-driven)
   - whether a fixture row exists

   Save the full table to scratch. Show the user a condensed table.

   **STOP: wait for OK.** On autopilot, see `migration-workflow:autopilot`.
3. **Baseline.** Run the verify command on the untouched branch, so failures that were already there are known.
4. **Patches.** Keep one cumulative patch per future commit in scratch:
   1. Tier A
   2. Tier B (only if any sites exist)
   3. Mechanical follow-up the profile names, such as replacing a soft-deprecated API

   Commit them later with `git apply --cached`, so a file holding several commits' hunks splits cleanly.
5. **Evidence** (Tier B only). See `references/evidence-kit.md`: one before/after per changed value, from a scratch mock of the most descriptive real component. Never-visible and server-driven sites get a PR note instead of a mock.
6. **Fixture rows.** Add rows only for pairs the fixture doesn't already cover, then run the fixture test.
7. **Verify.** Use `references/verify.md`: the plan's verify command, once, continuing after errors. Grep the scope for leftovers and give each one a reason.
8. **Review.** This is the one review gate for every migration PR. Item steps 4 and 6 run it too (`migration-workflow:item-workflow`). Use the skills on the plan file's **Review skills** line.
   - Style review on the diff: fix every FAIL, at most two passes.
   - Correctness review, pinned to the right base. A review against the wrong range reviews someone else's diff.
     - stacked slice: the **previous slice's branch**, or `origin/<base branch>` for the first slice of a stack
     - unstacked PR (item steps 4 and 6): `origin/<base branch>`
   - **Review the final diff, not a draft.** Style fixes within the two passes are part of the style review. Any change after that, including correctness fixes, means running both reviews again.
   - Pre-existing bugs on lines you only touched go in the PR's notes, unfixed.
   - Write the results as one line for the report and the PR's Evidence section: `Review: style <n> pass(es), <k> FAILs fixed; correctness vs <base>: <each finding, fixed or noted>`.
9. **Owner list.** Add the off-source and deferred values to the item's owner list (`../item-workflow/references/owner-sync.md`). Point to existing rows instead of repeating them.
10. **Report.**
    - inventory counts
    - patches
    - verify results with time taken
    - review results
    - open questions
    - wall-clock time

    **STOP: wait for "commit".** Then use `migration-workflow:shipping`. On autopilot, see `migration-workflow:autopilot`.

## Unmatched values
When a value has no exact or near source match, triage it in scratch, never in the shipped module. See `references/triage.md`. Ask before adding anything to the destination. Present all candidates in one batch, each with the proposed folder, name, nearest entry and distance. On autopilot, see `migration-workflow:autopilot`.

## Leave alone, note in the PR
- dead code and always-true availability checks
- existing bugs on touched lines
- imports that may now be unused (the final sweep handles them)
- anything the plan defers (dynamic or dark variants, IB, server-driven values)
- the generator's unrelated rewrites: revert them

## Token economy
Read `references/token-economy.md` once per session. In short:
- Downscale images before reading them.
- Read each render once.
- Read the fixture instead of the tracker copy.
- Filter build logs down to the errors.
