---
name: automate
description: >-
  Runs a charted migration without stopping for the user: each stop (inventory
  OK, commit, decisions, owner sync, tracker drafts) becomes an automatic
  choice within the existing rules, logged for review. Use when the user turns
  this on or off ("autopilot on", "keep going until the item is done",
  "autopilot off"), resumes it ("continue migration automate"), or when a Stop
  hook says migration automate is on. It never charts: plan does that first.
---

# Automating a migration

Automate runs the `migration-workflow` skills without stopping for the user: every stop where they would answer becomes an **automatic choice**, logged for review. It changes *who answers*, not *what's allowed*: every rule in `migration-workflow:plan`, `migration-workflow:prepare` and `migration-workflow:migrate` (including its shipping reference) still applies: tiers, separate commits, the review gate, `pr-lint`, `stack-preflight` and the budgets.

The user trades their stops for a record that is only useful if complete, so automate never bends one rule: **log the row, then act**.

`state` below means `node "<this skill's directory>/scripts/state.mts"`, run from inside the migrating repo; the script keeps its state file at that repo's root.

## Turning it on
Trigger: "automate [slice|item|migration] [target]", "autopilot on …", or invoking this skill.

1. **Require a plan file.** Automate never charts, because the destination and source of truth are the user's call. With no plan file, stop and point to `migration-workflow:plan`.
2. **Scope.** If the user gave none, ask once, with `item` first as the default, and wait:
   - `slice`: finish the slice in progress, or the next one, up to its open PR
   - `item`: run the item's remaining steps through deleting the old API
   - `migration`: every item in the plan file, in order
3. **Automation log.** Find the plan file's `Automation log:` link (older plan files: `Autopilot log:`). If it's `none`, create the log document next to the plan file (format in `../../references/records.md` §Automation log) and link it from the plan file.
4. **State file.** Run:
   ```bash
   state on --scope item --target "<item>" --plan "<plan link>" --log "<log link>" --next "<one line>"
   ```
   It writes `.context/migration-automate.json`, which must be git-ignored (the script adds it to `.git/info/exclude` if needed) and which the Claude Code Stop hook reads to keep the session going. An older `.context/migration-autopilot.json` is renamed on first run.
5. Tell the user in two lines: the scope, the log link, and how to stop ("automate off", "autopilot off" or "stop").

## Turning it off
- **The user says** "automate off", "autopilot off" or "stop", or the **scope is done** (below): `state off`, then summarize.
- **Hard stop** (below): `state hard-stop --reason "<why>"`, then summarize. The file stays so the next session sees why it stopped; turning automate on again clears the stop.

The **summary** gives the rows logged and how many are `owner-pending`, PRs opened, what's blocked and on whom, and the next step. Link the log; don't paste it.

## The loop
Run the skill the current step needs, exactly as written: `migration-workflow:prepare` for steps 1–4, `migration-workflow:migrate` for slices and for deleting the old API, with its shipping reference after each slice. At each stop, look it up in the override table, then:

1. **Log the row** in the Automation log (question, options, choice, reason, how to revert).
2. **Act** on the choice.
3. **Mark progress**: `state progress --mark "<row # or HEAD sha>" --next "<what's next, one line>"`.

After a compaction or a Stop-hook nudge, work resumes from the `--next` line, so make it specific: "slice Settings: run verify (step 7)", not "continue".

## Override table
| Stop | Automate does | Decided by |
|---|---|---|
| `migrate` step 2: wait for OK on the inventory | Accept it. Sites the inventory couldn't classify become deferred rows in the PR notes, not guesses. | session |
| `migrate` step 10 / shipping: wait for "commit" (or `Commit and ship this slice`) | Commit the patches in shipping order, run `stack-preflight` and `pr-lint`, push, open the stacked PR, log its number. | session |
| Propose a living-plan, map or tracker edit | Save it, and log that it was saved. | session |
| Show the ticket list or draft before creating | Create it, and log what was created. | session |
| `prepare` step 2: Decide (grilling) | Write the question and options, choose the one most faithful to the source of truth and the profile's rules, then write the usual `Decided YYYY-MM-DD.` record, Glossary entry or ADR. | `decider` |
| `prepare` step 3: Owner sync | Prepare the rename list and owner list as `../../references/owner-sync.md` says. Answer each off-source value as the owner would, with **map** (within the profile's near rule) or **drop** (when the value is never shown or a near entry covers its use) only; otherwise **defer** (leave it exactly where it is). Mark every answer `owner-pending`. | `decider` |
| Ask before adding to the destination | **Defer** the value and log it. Automate never adds a token, colour, API or catalog entry. | session |
| Budget blown twice, a subagent still stalled after moving up one tier, or a failure the debugging agent could not fix | **Hard stop.** | — |
| Merge | Never. PRs stay open for the team's review. | — |

**Why never "add".** Adding makes the code define its own truth, breaking the single source of truth (`migration-workflow:plan` §The red line, rule 1). Map and drop follow the source, and the owner still sees each as a Tier B change in its PR. A deferred value blocks only its own deletion; the rest of the item keeps moving.

**Escalation.** Where a row says `decider`, spawn the `decider` role (`../../references/roles.md`) with the plan file link, the question, the options and the evidence. Where it says `session`, choose yourself.

**Owner-pending is not done.** If the owner later answers differently, the row's Revert column says what to undo, and `migration-workflow:plan` §Keep the records takes it from there. As without automate, deleting the old API stays blocked while any of the item's deferred values are unanswered.

## Hard stops
Automate stops only when going on would mean grinding on without progress:
- a build-fix loop has gone over its time budget twice in this slice
- a subagent stalled, moved up one tier, and stalled again
- the debugging agent could not fix a failure that survived two fixes (`migrate` step 7)
- the Stop hook continued the session 3 times in a row with no new `state progress --mark` value. A repeated value counts as no progress, so give each mark a new one. The hook records this stop itself

Everything else is decided and logged: a failing baseline goes in the PR's notes, an unclear site is deferred, a CI formatter bot's changes are folded in as shipping says.

## Scope done when
- `slice`: the slice's PR is open and passes `pr-lint --pr`.
- `item`: the final sweep of the old API's deletion passes, or every remaining step is blocked on `owner-pending` rows (report exactly which).
- `migration`: the `item` condition holds for every item in the plan file.

## Resuming
After a Stop-hook message, after a compaction, or in a new session: run `state show`, read the plan file once, read the last rows of the Automation log, then continue from `next`. Don't re-read what the state file and log already say.

## Agents without a Stop hook
The hook (`hooks/automate-stop.mts`) is Claude Code only. Elsewhere, automate stops when the session does, so write each `--next` line for a new session told "continue migration automate".
