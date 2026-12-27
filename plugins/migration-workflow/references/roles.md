# Roles

Who runs each part of a migration, and on what tier of model.

| Role | Runs as | Tier | Used in | Brief |
|---|---|---|---|---|
| `planner` | main session | strong | `plan` (charting), `prepare` step 2 (Decide) | the skill itself |
| `lead` | main session | standard | `migrate`, `prepare` steps 1, 3 and 4, `plan` (routing and records) | the skill itself |
| `auditor` | subagent, read-only | fast | `plan`'s audit fan-out, `prepare` step 1 (Audit) | `roles/auditor.md` |
| `slice-inventory` | subagent, read-only | standard | `migrate` step 2 (Inventory) | `roles/slice-inventory.md` |
| `tier-a-worker` | subagent | fast | `migrate` Tier A edits and deleting the old API, `prepare` step 4 (Add) | `roles/tier-a-worker.md` |
| `tier-b-worker` | subagent | standard | `migrate` Tier B edits and evidence mocks | `roles/tier-b-worker.md` |
| `decider` | subagent, read-only | strong | `automate`'s Decide-step and owner-sync choices | `roles/decider.md` |

The `lead` runs every build, test and render, and makes every commit. The one exception is the debugging agent in `migrate` step 7, which gets the verify command, the simulator udid and everything tried so far. Workers only edit: a compile or test failure goes back to the worker whose patch caused it.

## Spawning a role
If the installed adapter provides an agent named `migration-workflow:<role>`, use it as the type. Otherwise spawn a subagent on that tier and give it the role's brief, plus the inputs the brief lists.

`decider` can be a subagent on the strong tier because it never asks the user anything: it weighs options and returns one choice.

`planner` and `lead` can't be subagents: they stop for the user and grill them. Start the session on that tier instead, through the adapter's `migration-workflow:planner` or `migration-workflow:lead` profile where it provides one.
