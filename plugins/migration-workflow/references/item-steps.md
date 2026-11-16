# Item steps

A migration is a list of **items**: one foundation area each, such as palette, typography, a component family, an endpoint group, or a screen family. Every item runs the same six steps, in this order.

| Step | Skill | Role | Done when |
|---|---|---|---|
| 1 Audit | `migration-workflow:prepare` | `auditor` | the audit document is attached to its ticket, every legacy API with a count |
| 2 Decide | `migration-workflow:prepare` | `planner` | each decision ticket has a `Decided YYYY-MM-DD.` comment |
| 3 Owner sync | `migration-workflow:prepare` | `lead` | the owner has answered and the answers are recorded |
| 4 Add | `migration-workflow:prepare` | `tier-a-worker` | the additive PR merges with its review results |
| 5 Migrate | `migration-workflow:migrate` | `lead` + workers | the fixture covers every legacy row and nothing outside the module calls the legacy API except deferred rows |
| 6 Delete old API | `migration-workflow:migrate` | `tier-a-worker` | the legacy API is gone and the final sweep passes |

Each skill holds the full completion criteria for its steps. Roles and model sizes are in `roles.md`.

## Blocking pattern
- Step 3 is blocked by the item's grilling tickets.
- Step 4 is blocked only by the decisions that change *which* tokens or APIs exist or how they're spelled, and by the module skeleton.
- Step 5 is blocked by step 4 and by the mapping decisions (legacy values, off-source values, the adoption rule).
- Step 6 is blocked by step 5 and step 3: off-source values block deletion until the owner answers.

A step that only waits for the owner can't go ahead now. Owner sync that has been sent but not answered blocks only step 6, so step 5 can still go on.

## Tiers
- **Tier A**: no observable change. Proven mechanically by the fixture, a contract test or the compiler, never by eye.
- **Tier B**: an intended change. Shown with before/after evidence that the owner reviews.

They share a PR but never a commit, and Tier B always comes second so it can be reverted alone. Every PR says which tiers it contains. The profile defines what "observable" and "near" mean for its kind. `action-legend.md` lists every action with its tier.
