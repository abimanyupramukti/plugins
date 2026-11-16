---
name: update
description: >-
  Use at the end of (or during) a working session in any project when what was
  learned should flow back into the user's own plugins — "update my plugins
  with what we learned", "add this to the skill", "the skill should have told
  you that", "capture this session into the plugin", "make the plugin do this
  next time" — or when the user corrected a behaviour that one of their
  installed plugin skills caused or should have prevented. Also applies the
  changes chosen in a plugin audit. Proposes general skill changes, then opens
  a PR in the plugins repo after approval.
---

# Plugin update

Lessons happen in project sessions; the plugins should learn them once, so
every project benefits. This skill turns what happened in the current session
into general improvements to the user's own plugin skills, and ships them as a
PR in the marketplace repo (`~/Documents/Workspaces/plugins` unless the user
names another).

## 1. Collect lessons from this session

Look back over the conversation for:

- corrections the user made, especially repeated ones;
- rules added to the project's `CLAUDE.md`/`AGENTS.md`, checks added, or
  memories saved during the session;
- a workflow repeated several times that a skill could have done in one step;
- places where an installed skill was wrong, missing a step, or misled you.

Ask the user, with one open question, whether there is anything else they want
captured.

## 2. Sort each lesson

For each lesson, decide where it belongs:

- **an existing skill** of the user's plugins (list them:
  `ls <repo>/plugins/*/skills/`; read the candidate `SKILL.md`);
- **a new skill** in an existing plugin, only when no skill covers it and the
  lesson passes `../../references/rules.md` §Skill, reference or hook;
  otherwise a reference of the skill that uses it, or a hook when a script
  can decide it. Name a new skill by `../../references/rules.md` §Skill names;
- **not a plugin change**: a fact about this one project stays in its
  `CLAUDE.md`, memory, `.context/DECISIONS.md`, notebook or knowledge base.
  Say so and skip it.

Only the user's own marketplace plugins are edited, never third-party ones.

## 3. Generalize, then propose

Rewrite each lesson as a general rule with its reason. **No project facts in
skills**: no project or app names, people, hosts, IPs, keys, data, file
paths from the project, or quotes that identify it. Use neutral examples
("a family app", "a reader app").

Propose with the question tool (AskUserQuestion in Claude Code; multi-select),
one option per change: `<plugin>:<skill>: <the change in one line>`. Put the
exact wording in the option's description or preview.

## 4. Apply on a branch

In the marketplace repo:

1. `git status` must be clean (otherwise stop and tell the user). Then
   `git fetch origin`, and branch from `origin/main` (`main` may be checked
   out in another worktree, where `git switch main` fails).
2. Branch: `feat/<plugin>-<topic>` (one branch per update; one PR may touch
   several plugins).
3. Edit the skills. Keep each `SKILL.md` lean: detail goes in `references/`.
   Explain the why rather than adding all-caps MUSTs.
4. Bump each touched plugin's version (patch for wording fixes, minor for new
   behaviour, a new skill or a renamed one) with
   `python3 -I <repo>/plugins/plugin-maintenance/scripts/sync_manifests.py --bump <plugin>=<patch|minor> <repo>`.
   The neutral `plugin.json` is the only file to edit by hand; the script copies
   its shared fields to `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`
   and the catalogs, and gives the Codex version a fresh `+codex.<timestamp>`.
   After any other edit to a neutral `plugin.json`, run it without `--bump`.
   Update the README row when a skill's coverage changes.
5. Run `python3 -I <repo>/plugins/plugin-maintenance/skills/audit/scripts/static_check.py <repo>`
   and `python3 -I <repo>/plugins/plugin-maintenance/scripts/sync_manifests.py --check <repo>`,
   and fix any error.
6. Commit following the repo's convention (check with
   `git-workflow:commit-rules`), with the version bump as its own commit in the same convention.

## 5. Open the PR, never merge

Push and open the PR with `git-workflow:pull-request`: what changed per skill
and the session lesson behind each change (generalized). Don't merge unless the
user explicitly asks (`git-workflow:automerge`).

Tell the user the PR link and that installed copies update after the PR merges
and the marketplace is refreshed (`/plugin marketplace update` in Claude Code).
