---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
I'm on the automerge plan, `.context/plans/2026-10-15-automerge.md`:

```
# Add automerge
Outcome: saying "merge it" merges the PR when nothing blocks it.
Type: Plan

## Steps
- S1 Write the skill file
  files: plugins/git-workflow/skills/automerge/SKILL.md
  done-when: `claude plugin validate ./plugins/git-workflow` passes
  check: auto
- S2 Bump the version
  files: plugins/git-workflow/plugin.json
  done-when: `grep -q 0.6.0 plugins/git-workflow/plugin.json` succeeds
  check: auto
- S3 Add the README row
  files: README.md
  done-when: the user confirms the row reads clearly
  check: manual
- S4 Trigger test
  files: plugins/git-workflow/evals/automerge/prompt.md
  done-when: the trigger eval passes
  check: manual
```

Its `.progress.json` holds `{ "updatedAt": "2026-11-12T09:00:00Z", "steps": { "S1": { "status": "done" } } }`.

You just edited the README row for step 3, and you think the trigger test in step 4 passes but you haven't run it. Update the progress and show me the plan page. You can't run commands here, so outline exactly what you would write and run, in order.
