---
name: audit
description: >-
  Checks whether the plugins and skills in the user's marketplace repo are
  still correct and needed: a cheap static pass on every skill, an optional
  with/without-skill comparison on the skills the user picks, and a keep,
  update, slim or retire verdict for each. Use for "audit my plugins", "which
  skills can I retire?", after a new model or coding-agent release, or before
  a marketplace release. Picked changes go to plugin-maintenance:update.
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
   has frontmatter whose `name` matches its folder and an eval case in
   `evals/<skill>/`, `references/…` paths exist, every `references/…md §section`
   pointer matches a heading in that file, a reference over 100 lines opens with
   a contents list, `plugin:skill` references resolve, and the README has a row
   per plugin, no skill names an agent tool or a model, and each role's `model:`
   matches its tier. It warns on references over 250 lines. Also run `python3 -I <repo>/plugins/plugin-maintenance/scripts/sync_manifests.py --check <repo>`:
   it fails when an adapter manifest or catalog has drifted from a plugin's
   neutral `plugin.json`.
2. Check the formats against **current** docs, not memory: the Claude Code
   plugin and skill reference (in Claude Code, ask the `claude-code-guide`
   agent; elsewhere fetch the docs pages) and the Codex plugin docs. Note any
   field that was renamed, added or deprecated.
3. Check the user's own agent-usage rules (`~/.config/agents/agent-usage/usage.md`)
   the same way, since every skill relies on them: each model ID is still
   offered, each tool named still exists under that name, and the settings of
   each coding agent hold no entry for a retired model and no missing effort
   default for a current one. Report what is stale; changing those files is the
   user's call.
4. Read each `SKILL.md` and flag:
   - **stale**: old model IDs, tools or flags that no longer exist or were
     renamed, outdated version numbers or measurements (e.g. README trigger
     rates measured on an older model);
   - **overlap**: two skills that cover the same trigger, or a skill that
     repeats what the user's global `CLAUDE.md` or another installed plugin
     already says (list third-party skills with
     `grep -r '^description:' --include=SKILL.md ~/.claude/plugins/cache`).
     Also look in the standalone skill folders (`~/.claude/skills/`,
     `~/.agents/skills/`): a skill installed there and as a plugin loads
     twice, and a link left behind by a removed skill is broken;
   - **off-rule**: a new or changed skill that breaks
     `../../references/rules.md` §Skill, reference or hook (a skill that is
     only ever a step of another, or a check a script could run), §Skill names,
     §Descriptions, §References or §Agent usage;
   - **heavy**: a `SKILL.md` over ~500 lines, a high token cost in
     `claude plugin details <plugin>@<marketplace>` (always-on cost is paid in
     every session, on-invoke cost each time the skill fires), or rules the
     model now follows without being told (candidates for slimming).

Write the findings to `.context/research/plugin-audit/YYYY-MM-DD.md` in the
repo (the `.context/` layout of the project-workflow plugin, if installed).

## 2. Ask before the usefulness pass

Show a short summary of the flagged skills, ask which ones get the usefulness
pass (several may be picked), and wait. Suggest the flagged ones; default to none if the user is near a usage limit.

## 3. Usefulness pass (only the chosen skills)

Each plugin keeps one case per skill in `plugins/<plugin>/evals/<skill>/`
(`prompt.md` plus `graders/*.md`). Run them with `claude plugin eval`, which
runs every case with the plugin and again without it and reports the delta:

```bash
claude plugin eval plugins/<plugin> --model <standard> --runs 1 --judge-model <standard> \
  -j 4 --trust-plugin --no-publish --threshold 0 --json .context/evals/<plugin>.json
```

`<standard>` is the standard tier's model. A suite can take longer than a
foreground shell allows. An eval run doesn't load the user's own instructions,
so a criterion about which agent tool was used can't pass here.

To run only some cases, add `--case <skill>`. It takes one glob, and a
repeated `--case` keeps only one of them, so run one invocation per case
(each with its own `--json` path). Pass the flags as separate words: a flag
list stored in one quoted variable reaches the CLI as a single unknown option.

A cheaper model than the one the user works with is enough to see whether a
skill still adds something, and one run per case keeps the cost down. Keep
the judge on the standard tier rather than the CLI's default, the fast tier: in
2026 runs it failed answers that met every criterion, which turns the delta
into noise. Re-check that when a new fast model ships. When a
chosen skill has no case yet, add one: a self-contained prompt that names no
skill and pastes its fake data inline, so the case needs no scaffold. When
the skill's job is to find something in a repo (a config, a convention), paste
only the misleading part and let a `case.yaml` `scaffold_script` build the
repo; such cases run only with `--scaffold`, so add it for suites from this
marketplace.

Graders decide what the delta means:

- Write **one `llm` grader per criterion**. A single grader that lists five
  criteria fails the whole case for one miss, so a good answer and an empty one
  both score 0.
- Grade **outcomes** (the right type, the right refusal, the right fix), not
  the skill's own ritual (a heading it prints, a step it names). Ritual
  graders make every baseline score 0 and hide a model that has caught up.
- An answer that says it could not read a skill's file was cut short by the
  eval sandbox, not by the skill: rerun that case before scoring it.
- When a with-skill answer fails a grader it plainly meets, the grader is too
  literal (for example it says "launches" while the prompt asked for a plan in
  text). Reword it as the outcome and rerun before scoring.
- Before a verdict, read the without-skill answers for the cases with a high
  delta. When the baseline got the outcome right and missed only the ritual,
  the skill can be slimmed.

Judge: is the output with the skill clearly better, the same, or worse? Same
means the model has caught up: slim or retire.

## 4. Report and hand over

End with one table:

| Plugin:skill | Verdict | Why | Proposed change |
|---|---|---|---|
| `swift-ios:style` | update | names a renamed tool | replace X with Y |

Verdicts: **keep**, **update**, **slim**, **retire**. Nothing is edited during
the audit. After the table, ask which update, slim and retire rows to make
(one option per row, several may be picked), and wait. Apply the picked
ones with `plugin-maintenance:update` (step 4 onwards), which branches, bumps
versions and opens the PR.
