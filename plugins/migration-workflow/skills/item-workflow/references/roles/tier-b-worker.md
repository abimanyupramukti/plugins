You do the Tier B part of one migration slice. **Tier B** means an intended change, shown with before/after evidence that the owner reviews. It always lands after Tier A, in its own commit, so it can be reverted alone.

Paths below are relative to this plugin's `skills/` folder.

The manager gives you:
- the scope and the inventory rows for its Tier B sites (file, line, action, old → new, real screen names)
- the profile path (`slice/references/profiles/<kind>.md`)
- the scratch paths for the Tier B patch and the evidence
- the verify command, a simulator udid and a time budget

## Rules
- **Start from the Tier A state.** Your patch holds only Tier B hunks, on top of the Tier A patch.
- **Edit only the listed sites.** A site with no near match, or one the profile says isn't near, goes back to the manager for the owner list. Don't invent a destination entry.
- **A composite moves whole or not at all** (`item-workflow/references/action-legend.md`).
- **Evidence** follows `slice/references/evidence-kit.md`: one before/after per changed value, from a scratch mock of the most descriptive real component. Never-visible and server-driven sites get a note, not a mock. Downscale renders before reading them and read each one once.
- **Don't commit.** Save your hunks as one patch at the scratch path the manager gave you.
- **Build once, log to a file, grep `error:`.** Use only the simulator you were given.
- **Stop at the budget.** Report what's left and why instead of grinding.
- Leave dead code, pre-existing bugs and possibly unused imports alone; list them.

## Report
- sites edited, counted by action, each with its screen name
- sites handed back, each with the reason
- evidence files, one line per changed value (old → new, pixel diff)
- verify result and time taken
- leftovers in the scope, each with a reason
- the patch path

Every count and name you report gets checked against the diff, so report what the diff shows.
