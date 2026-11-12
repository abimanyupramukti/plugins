---
name: enforce-rule
description: >-
  Use when the user corrects the same kind of mistake twice, or says "make this
  mandatory", "I don't want to nitpick this again", "ban X in this project",
  "why did you copy that pattern again", "enforce this" — copied components,
  one-off styles, raw colours, code comments, a state drawn several ways,
  forbidden wording — or when a recorded decision is a rule code must keep.
  Turns the correction into one project rule plus an automatic check (a
  static test or lint rule), with a single source of truth.
---

# Enforce a rule

A correction the user has to repeat is a missing rule. Fix the instance, then
make the whole class of mistake fail the build, so neither you nor any agent
can make it again and the user never reviews it by hand.

## 1. Fix the instance, then the class

- Fix what the user pointed at.
- Find every other instance of the same kind (`grep` for the pattern: every
  `type="file"`, every `//` comment, every colour literal) and fix them the
  same way, in the shared piece where one exists.

## 2. Write the rule once

The project's `CLAUDE.md` (or `AGENTS.md`) is the **single source of truth**
for the rule. Add a short numbered rule under a clear heading: what is
required, the one allowed way to do it, and that the check must never be
weakened to make a change pass.

Memory then holds only **why** the rule exists and a pointer to it:
`Rule lives in CLAUDE.md "Components (mandatory)" and test/components-rules.test.ts.`
Don't copy the rule text into memory, briefs or other docs; they point at
`CLAUDE.md`. Copies drift.

## 3. Add the check

Use the cheapest check that reads the source. Examples for each stack are in
`references/checks.md`.

| Stack | Check |
|---|---|
| Web / TypeScript | a static rule test in the normal test suite that scans source files |
| Swift / iOS | a SwiftLint `custom_rules` entry, run with `swiftlint lint --quiet` |
| Anything else | the project's linter's custom rule, or a test that greps the source |

- **No UI automation tests, end-to-end tests or snapshot tests.** Checks read
  source text; they never drive the app.
- Real exceptions go in **one small allowlist** that the check reads, each
  entry with a reason (`public/logo.svg: artwork colours`). Adding an entry
  needs the user's approval. Never widen a check in any other way.
- Run the check on the current code. It must pass after your fix, and it
  must fail on a deliberately broken sample before you trust it
  (`references/checks.md`, "Prove the check works").

## 4. Close the loop

- Tell the user: the rule (where), the check (file), and the allowlist, if any.
- Briefs written by project-workflow:build-feature pick the rule up as a hard rule
  from `CLAUDE.md`.
- For design-system rules (tokens, components, one look per state), see
  `build-feature`'s `references/design-system.md`.
