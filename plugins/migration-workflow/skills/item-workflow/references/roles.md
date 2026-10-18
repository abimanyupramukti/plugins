# Roles

Who runs each part of a migration, and on what size of model. Each agent's adapter maps the size to a concrete model; with no adapter, use the closest model your agent offers.

| Role | Runs as | Model size | Used in | Brief |
|---|---|---|---|---|
| `planner` | main session | largest | charting, item step 2 (Decide) | the skill itself |
| `lead` | main session | mid-size | slices, shipping, record-keeping | the skill itself |
| `auditor` | subagent, read-only | smallest | charting audit fan-out, item step 1 (Audit) | `roles/auditor.md` |
| `slice-inventory` | subagent, read-only | mid-size | slice step 2 (Inventory) | `roles/slice-inventory.md` |
| `tier-a-worker` | subagent | smallest | slice Tier A edits, item steps 4 (Add) and 6 (Delete old API) | `roles/tier-a-worker.md` |
| `tier-b-worker` | subagent | mid-size | slice Tier B edits and evidence | `roles/tier-b-worker.md` |
| `decider` | subagent, read-only | largest | autopilot's Decide-step and owner-sync choices when no advisor tool is available | `roles/decider.md` |

## Spawning a role
If the installed adapter provides an agent named `migration-workflow:<role>`, use it. Otherwise spawn a subagent on that size of model and give it the role's brief, plus the inputs the brief lists.

`decider` can be a subagent on the largest model because it never asks the user anything: it weighs options and returns one choice.

`planner` and `lead` can't be subagents: they stop for the user and grill through the question tool. Start the session on that size of model instead, through the adapter's `migration-workflow:planner` or `migration-workflow:lead` profile where it provides one.

## Stalls
A subagent that stalls twice moves up one size, once, with the same brief. If that stalls too, or it was already mid-size, the main session takes it over.
