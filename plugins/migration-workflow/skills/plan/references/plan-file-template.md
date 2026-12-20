# Plan file template

One tracker document per migration, titled **Migration plan: <name>**, kept under 6 KB.

It holds **facts and pointers**. It never holds progress or history:
- progress goes in each item's living plan comment
- decisions go in decision records and ADRs

Every field below is either filled or written as `fog: <decision ticket>`.

```markdown
# Migration plan: <name>
Updated <YYYY-MM-DD>.

## Destination
<One paragraph: what done looks like. Old APIs deleted, new API used everywhere, names aligned.>

## Source of truth
- Values: <artifact + link, e.g. a Figma file, an OpenAPI spec, a style-guide doc>
- Names: <e.g. "code word order"; the source is renamed to match through owner sync>
- On drift: <the source wins; accepted per PR as Tier B>
- Never: <e.g. invent a value the source lacks — it goes to the owner list>

## Profile
<design-tokens | ui-components | networking | code-style | uikit-to-swiftui | custom>
Project deviations from the profile: <bullets, or "none">

## Owner
<who answers owner sync> via <channel>. Owner-list document: <link>.
Automation log: <link, or "none" until automate first runs>

## Items
| Order | Item | Milestone | Living plan comment |
|---|---|---|---|
| 1 | <item> | <milestone> | <link or "not started"> |

## Project facts
- Repo / base branch: <repo> / <branch>
- Destination module: <path>; generator: <command>; files the generator also rewrites that must be reverted: <list or none>
- Migration-map fixture: <path>; its test: <command>
- Verify: <command>; simulator pin: <how to pick one>; extra checks: <e.g. ibtool on changed IB files>
- Build quirks: <e.g. build packages from the repo root>
- Branch prefix: <prefix>/<slug>
- PR template: <path>; sections to fill: <list>
- Labels: mandatory <list>; choose others from the repo's set; never add <review-gate labels>
- PR deny patterns: <each regex in backticks, e.g. `ABC-\d+` `tracker\.example/`> (private refs such as tracker ids and links, rejected in shared places)
- Never-map targets: <values that are never offered as a replacement, e.g. brand or transit colours>
- Review skills: <style review, correctness review> (the base comes from `migration-workflow:migrate` step 8)

## Standing rules
<Project-specific decisions every slice must follow, one line each with a link to its record.>

## Living state
- Map issue: <link>
- Glossary: <link>; ADRs: <links>

## Out of scope
<bullets>
```

## Reading it
- Read it once at the start of a session, then use it from memory.
- If it's wrong, fix it in place before continuing: a wrong plan file misleads every later session.
- The **Branch prefix** and **PR deny patterns** lines are read by the PR hook (`migration-workflow:migrate` §Shipping), from the plan file in the repo or its copy at `.context/migration-plan.md`. Keep each pattern in its own backticks, and older plan files' `Private-ref patterns:` line works the same way.
