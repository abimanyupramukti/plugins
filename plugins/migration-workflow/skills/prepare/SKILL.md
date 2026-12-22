---
name: prepare
description: >-
  Gets one item of a charted migration ready before its call sites move: audit
  its uses, decide its open questions with the user, send the owner the rename
  list and off-source values, and add the new API, tokens or components in one
  additive PR. Use for "audit the typography item", "decide its open
  questions", "send the owner list" or "add the new tokens"; moving call sites
  is migrate.
---

# Preparing an item

An item's first four steps get everything ready before any call site moves: what exists, what's decided, what the owner says, and the new API in place. Moving call sites (step 5) and deleting the old API (step 6) are `migration-workflow:migrate`; the overview of all six steps and what blocks each is in `../../references/item-steps.md`.

This skill runs as the `lead` role on the standard tier, except step 2, which runs as `planner` (`../../references/roles.md`). Steps 1 and 4 are mechanical, so they go to subagents, except a step 4 that touches only a few files.

## Start of every session
1. Read the **plan file** once. It holds the destination, profile, owner and project facts. Note its **Review skills** line: those are the reviews step 4's review gate runs.
2. Read the item's **living plan comment** once, by id.
3. Read the migration-map **fixture** from the repo rather than the tracker copy. The fixture is current; the tracker copy isn't backfilled.
4. Read the profile the plan names: `../../references/profiles/<kind>.md`.

If the plan file is missing, stop and use `migration-workflow:plan`.

## The four steps
Each step has a completion criterion. Stop at it.

1. **Audit.** Count every use of the item by API and package, compare source values with code values, and list drift and off-source values. Hand it to the `auditor` role (fast tier, read-only) and spot-check what comes back. *Done when* the audit document is attached to its ticket and every API the legacy surface exposes appears in it with a count.
2. **Decide.** Grill the open questions with the user as `migration-workflow:plan` §4 does: grilling's rounds and recommended answers. This runs as the `planner` role on the strong tier, in the main session, since it needs to ask the user. *Done when* each decision ticket has a `Decided YYYY-MM-DD.` comment, new terms are in the Glossary, and cross-item decisions are ADRs (`../../references/records.md`).
3. **Owner sync.** Send the owner the rename list (source names → code word order) and the **owner list** (off-source values, each awaiting map / add / drop), as `../../references/owner-sync.md` describes. Until the owner answers, off-source values stay exactly where they are; when answers arrive, `migration-workflow:plan` §6 records them. *Done when* the owner has answered and the answers are recorded on the ticket.
4. **Add.** One additive PR puts the new API in the destination module, with value tests against the source. No call site changes in this step. Hand the edits to the `tier-a-worker` role (fast tier) with the decided entries, and spot-check its patch; when they touch only a few files, make them yourself. After verify and before shipping, run the review gate below, then ship it as `migration-workflow:migrate` §Shipping says (not stacked). *Done when* the PR merges with the review results in its Evidence section.

Steps 3 and 4 can run in parallel: step 4 is blocked only by the decisions that change which entries exist or how they're spelled, and by the module skeleton, not by the owner's answers.

## Review gate (step 4)
Run the Review step exactly as `migration-workflow:migrate` step 8 defines it: style review on the diff, fix every FAIL, at most two passes; then a correctness review. This PR isn't stacked, so the correctness-review base is `origin/<base branch>`. Re-run both after any change made after the style passes, including correctness fixes. You run it yourself on the combined diff; the worker doesn't review its own patch.

## Ask before adding to the destination
Any new token, colour, API or catalog entry needs the user's OK and a decision record, because the code would otherwise start defining its own truth. Present the candidates in one batch. When automating, see `migration-workflow:automate`: it never adds.

## Records
At the end of every step, sync the tracker: close or advance the ticket, update the item's living plan comment, and add the decision to the map's "Decisions so far" (`migration-workflow:plan` §6). Propose the living-plan edit before saving it. When automating, see `migration-workflow:automate`.
