# Roles

Who runs each part of a migration, and on what size of model. Each agent's adapter maps the size to a concrete model; with no adapter, use the closest model your agent offers.

| Role | Runs as | Model size | Used in | Brief |
|---|---|---|---|---|
| `planner` | main session | largest | `plan` (charting), `prepare` step 2 (Decide) | the skill itself |
| `lead` | main session | mid-size | `migrate`, `prepare` steps 1, 3 and 4, `plan` (routing and records) | the skill itself |
| `auditor` | subagent, read-only | smallest | `plan`'s audit fan-out, `prepare` step 1 (Audit) | `roles/auditor.md` |
| `slice-inventory` | subagent, read-only | mid-size | `migrate` step 2 (Inventory) | `roles/slice-inventory.md` |
| `tier-a-worker` | subagent | smallest | `migrate` Tier A edits and deleting the old API, `prepare` step 4 (Add) | `roles/tier-a-worker.md` |
| `tier-b-worker` | subagent | mid-size | `migrate` Tier B edits and evidence | `roles/tier-b-worker.md` |
| `decider` | subagent, read-only | largest | `automate`'s Decide-step and owner-sync choices | `roles/decider.md` |

## Spawning a role
Spawn it with the subagent tool (Agent in Claude Code, `delegate_task` in T3 Code). If the installed adapter provides an agent named `migration-workflow:<role>`, use it as the type. Otherwise spawn a subagent on that size of model and give it the role's brief, plus the inputs the brief lists. Launch independent ones in one turn, in the background, and wait for their reports instead of polling. With no subagent tool, run the brief yourself, one at a time.

`decider` can be a subagent on the largest model because it never asks the user anything: it weighs options and returns one choice.

`planner` and `lead` can't be subagents: they stop for the user and grill through the question tool. Start the session on that size of model instead, through the adapter's `migration-workflow:planner` or `migration-workflow:lead` profile where it provides one.

## Stalls
A subagent that stalls twice moves up one size, once, with the same brief. If that stalls too, or it was already mid-size, the main session takes it over.
