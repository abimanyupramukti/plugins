---
name: plugin-audit
description: >-
  Use when checking whether the plugins and skills in the user's plugin
  marketplace repo are still valid, correct and needed — "audit my plugins",
  "are my skills still up to date?", "check the plugins after the model
  update", "which skills can I retire?", "is this skill still needed?", a new
  model or Claude Code / Codex release came out, or before a release of the
  marketplace. Runs a cheap static pass on every skill, then asks before the
  expensive with/without-skill comparison, and ends with keep / update / slim
  / retire per skill.
---

# Plugin audit

Models and agent tools change quickly. A skill that helped last month may now
be wrong (renamed tools, old model IDs, changed manifest format), redundant
(the model does it unaided), or overlap another skill. Find out cheaply first,
spend tokens only where it matters, and change nothing without approval.

The marketplace repo is `~/Documents/Workspaces/plugins` unless the user names
another. Work on an up-to-date `main` (`git pull --ff-only`).

## 1. Static pass (every skill, cheap)

1. Run the bundled checker:
   `python3 -I <this skill>/scripts/static_check.py <repo>`
   It checks the three marketplace catalogs list every plugin, manifests parse,
   names match folders, versions agree across `plugin.json`,
   `.claude-plugin/plugin.json` and `.codex-plugin/plugin.json`, every skill
   has frontmatter whose `name` matches its folder, `references/…` paths exist,
   `plugin:skill` references resolve, and the README has a row per plugin. It
   lists model IDs to check.
2. Check the formats against **current** docs, not memory: the Claude Code
   plugin and skill reference (in Claude Code, ask the `claude-code-guide`
   agent) and the Codex plugin docs. Note any field that was renamed, added or
   deprecated.
3. Read each `SKILL.md` and flag:
   - **stale**: old model IDs, tools or flags that no longer exist or were
     renamed, outdated version numbers or measurements (e.g. README trigger
     rates measured on an older model);
   - **overlap**: two skills that cover the same trigger, or a skill that
     repeats what the user's global `CLAUDE.md` or another installed plugin
     already says;
   - **heavy**: a `SKILL.md` over ~500 lines, or rules the model now follows
     without being told (candidates for slimming).

Write the findings to `.context/research/plugin-audit/YYYY-MM-DD.md` in the
repo (the `.context/` layout of the project-workflow plugin, if installed).

## 2. Ask before the usefulness pass

Show a short summary of the flagged skills and ask with the question tool
(AskUserQuestion in Claude Code; multi-select) which ones get the usefulness
pass. Suggest the flagged ones; default to none if the user is near a usage
limit.

## 3. Usefulness pass (only the chosen skills)

For each chosen skill, run 1–2 realistic prompts **with and without** the
skill on the current model, using fake data in a scratch folder. If the skill
has an `evals/` folder, use those cases (`claude plugin eval` reads the same
layout). Otherwise follow `skill-creator`'s run-and-compare steps, kept small:
no viewer, no benchmark unless asked.

Judge: is the output with the skill clearly better, the same, or worse? Same
means the model has caught up: slim or retire.

## 4. Report and hand over

End with one table:

| Plugin:skill | Verdict | Why | Proposed change |
|---|---|---|---|
| `swift-ios:style-review` | update | names a renamed tool | replace X with Y |

Verdicts: **keep**, **update**, **slim**, **retire**. Nothing is edited during
the audit. Once the user picks which changes to make, apply them with
`plugin-maintenance:plugin-update` (step 4 onwards), which branches, bumps
versions and opens the PR.
