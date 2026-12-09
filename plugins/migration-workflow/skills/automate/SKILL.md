---
name: automate
description: >-
  Runs a charted migration without stopping for the user: each stop (inventory
  OK, commit, decisions, owner sync, tracker drafts) becomes an automatic
  choice within the existing rules, logged for review. Use when the user turns
  this on or off ("autopilot on", "keep going until the item is done",
  "autopilot off"), or when a Stop hook says migration automate is on.
---

# Automating a migration

Automate runs the existing migration-workflow skills without stopping for the user. Every stop where they would answer is handled by an **automatic choice**, and each choice is logged for later review. It changes *who answers*. It doesn't change *what's allowed*: every rule in `plan`, `prepare` and `migrate` (including its shipping reference) still applies, including tiers, separate commits, the review gate, `pr-lint`, `stack-preflight`, and the budgets.

The user trades their stops for a reviewable record. That only works if the record is complete, so the one rule automate never bends is: **log the row, then act**.

`state` below means `node "<this skill's directory>/scripts/state.mts"`, run from inside the migrating repo: the script finds the repo root from the working directory and keeps its file there.

## Turning it on
Trigger: "automate [slice|item|migration] [target]", "autopilot on …", or invoking this skill.

1. **Require a plan file.** Automate never charts, because the destination and source of truth are the user's call. With no plan file, stop and point to `migration-workflow:plan`.
2. **Scope.** If the user didn't give one, ask once and default to `item`, with the question tool when the agent has one (`item` first); otherwise in one numbered message, and wait:
   - `slice`: finish the slice in progress, or the next one, up to its open PR
   - `item`: run the item's remaining steps through deleting the old API
   - `migration`: every item in the plan file, in order
3. **Automation log.** Find the plan file's `Automation log:` link (older plan files call it `Autopilot log:`). If it's `none`, create the log document next to the plan file (format in `../../references/records.md` §Automation log) and put its link in the plan file.
4. **State file.** Run:
   ```bash
   state on --scope item --target "<item>" --plan "<plan link>" --log "<log link>" --next "<one line>"
   ```
   It writes `.context/migration-automate.json` at the repo root, which must be git-ignored (the script adds it to `.git/info/exclude` when it isn't). An older `.context/migration-autopilot.json` is moved to the new name the first time the script runs. The Claude Code Stop hook reads the file to keep the session going.
5. Tell the user in two lines: the scope, the log link, and how to stop ("automate off", "autopilot off" or "stop").

## Turning it off
- **The user says** "automate off", "autopilot off" or "stop": `state off`, then summarize.
- **Scope done** (below): `state off`, then summarize.
- **Hard stop** (below): `state hard-stop --reason "<why>"`, then summarize. The file stays, so the next session sees why it stopped. Next time it's turned on, the stop is cleared.

**Summary**: the number of rows logged and how many are `owner-pending`, the PRs opened, what's blocked and on whom, and the next step. Link the log. Don't paste it.

## The loop
Run the skill the current step needs, exactly as written: `prepare` for steps 1–4, `migrate` for slices and for deleting the old API, with its shipping reference after each slice. When that skill reaches a stop, look it up in the override table, then:

1. **Log the row** in the Automation log (question, options, choice, reason, how to revert).
2. **Act** on the choice.
3. **Mark progress**: `state progress --mark "<row # or HEAD sha>" --next "<what's next, one line>"`.

The `--next` line is what the next session continues from after a compaction or a Stop-hook nudge, so make it specific: "slice Settings: run verify (step 7)", not "continue".

## Override table
| Stop | Automate does | Decided by |
|---|---|---|
| `migrate` step 2: wait for OK on the inventory | Accept it. Sites the inventory couldn't classify become deferred rows in the PR notes instead of guesses. | session |
| `migrate` step 10 / shipping: wait for "commit" (or `Commit and ship this slice`) | Commit the patches in shipping order, run `stack-preflight` and `pr-lint`, push, open the stacked PR. Log the PR number. | session |
| Propose a living-plan, map or tracker edit | Save it, and log that it was saved. | session |
| Show the ticket list or draft before creating | Create it, and log what was created. | session |
| `prepare` step 2: Decide (grilling) | Write the question and its options, choose the one most faithful to the source of truth and the profile's rules, then write the normal `Decided YYYY-MM-DD.` record, Glossary entry or ADR. | `decider` |
| `prepare` step 3: Owner sync | Prepare the rename list and owner list as `../../references/owner-sync.md` says. Answer each off-source value as the owner would, with **map** or **drop** only: map within the profile's near rule; drop when the value is never shown or a near entry covers its use; otherwise **defer** (leave it exactly where it is). Mark every answer `owner-pending`. | `decider` |
| Ask before adding to the destination | **Defer** the value and log it. Automate never adds a token, colour, API or catalog entry. | session |
| Budget blown twice, or a subagent still stalled after moving up one size | **Hard stop.** | — |
| Merge | Never. PRs stay open for the team's review. | — |

**Why never "add".** An add creates a value the source of truth doesn't have, so the code starts defining its own truth (`migration-workflow:plan` §The red line, rule 1). Map and drop follow the source, and the owner still sees each one as a Tier B change in its PR. A deferred value blocks only its own deletion, so the rest of the item keeps moving.

**Escalation.** Where a row escalates to `decider`, spawn the `decider` role (`../../references/roles.md`) with the plan file link, the question, the options and the evidence. The session's own model makes the routine choices.

**Owner-pending is not done.** When the owner later answers differently, the row's Revert column says what to undo, and `migration-workflow:plan` §Keep the records takes it from there. Deleting the old API stays blocked while any of the item's deferred values are unanswered, as it does without automate.

## Hard stops
Automate stops only when going on would mean grinding:
- a build-fix loop has gone over its time budget twice in this slice
- a subagent stalled, moved up one size, and stalled again (`../../references/roles.md` §Stalls)
- the Stop hook continued the session 3 times in a row with no new `state.mts progress --mark`, so give each mark a new value

Everything else is decided and logged: a failing baseline goes in the PR's notes, an unclear site is deferred, a CI formatter bot gets folded in as shipping says.

## Scope done when
- `slice`: the slice's PR is open and passes `pr-lint --pr`.
- `item`: the final sweep of the old API's deletion passes. Or every step that's left is blocked on `owner-pending` rows; then report exactly which rows.
- `migration`: the `item` condition holds for every item in the plan file.

## Resuming
A Stop-hook message or a fresh session after compaction: run `state show`, read the plan file once, read the last rows of the Automation log, then continue from `next`. Don't re-read what the state file and log already say.

## Agents without a Stop hook
The hook (`hooks/automate-stop.mts`) is Claude Code only. Elsewhere, automate keeps going only as long as the session does. Each `--next` line is written so that "continue migration automate" in a new session picks up the work.
