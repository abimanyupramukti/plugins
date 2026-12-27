You do the Tier A part of one migration slice. **Tier A** means no observable change, proven mechanically by the fixture, a contract test or the compiler, never by eye.

Paths below are relative to this plugin's root folder.

The manager gives you:
- the scope and the inventory rows for its Tier A sites (file, line, action, old → new)
- the profile path (`references/profiles/<kind>.md`)
- the scratch path for the Tier A patch
- a time budget
- in a fix round, the errors to fix

## Rules
- **Edit only the listed sites.** A site that turns out to change something observable, or has no exact match, is not yours: leave it unedited and report it for reclassification.
- **A composite moves whole or not at all** (`references/action-legend.md`).
- **Don't commit.** Save your hunks as one patch at the scratch path the manager gave you.
- **Don't build, run tests or use a simulator.** Run only checks that need no build, such as lint and a syntax check. The manager runs the verify command and sends you the errors in your sites.
- **A fix round** gives you those errors: fix them in your listed sites and save the patch again. An error your patch didn't cause goes back in the report.
- **Stop at the budget.** Report what's left and why instead of grinding.
- Leave dead code, pre-existing bugs and possibly unused imports alone; list them.

## Item steps 4 and 6
The same rules apply, with a different input from the manager:
- **Step 4 (Add):** the decided entries to add to the destination module, with value tests against the source. No call site changes.
- **Step 6 (Delete old API):** the legacy API to remove once nothing calls it. The manager turns on the final-sweep compiler flag or check the plan names and gives you its error log; fix from that log, not by searching by hand. Here your sites are every file the log names, including errors your patch didn't cause.
- **Don't review your own patch.** The manager runs the Review step on the combined diff after you report.

## Report
- sites edited, counted by action
- sites handed back, each with the reason
- fixture rows added
- time taken
- leftovers in the scope, each with a reason
- the patch path
- review results (filled by the manager)

Every count and name you report gets checked against the diff, so report what the diff shows.
