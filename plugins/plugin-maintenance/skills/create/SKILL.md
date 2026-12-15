---
name: create
description: >-
  Adds a new skill or plugin to the user's own plugin marketplace: decides
  whether the idea is a skill, a reference or a hook, names it, writes it with
  a description that follows the marketplace's rules, adds an eval case, tests
  the trigger, and opens a PR. Use when the user wants a new skill or plugin
  ("make a skill for this"), or when plugin-maintenance:update finds a lesson
  no existing skill covers. Changes to existing skills go to
  plugin-maintenance:update.
---

# Create a skill or plugin

A new skill costs a line in every session's skill list, so it has to earn its
place, load on the right requests and say exactly what it does. Everything here
follows `../../references/rules.md`; read the whole file first, since every
section applies to a new skill.

The marketplace repo is `~/Documents/Workspaces/plugins` unless the user
names another. Only the user's own marketplace is edited.

## 1. Decide what it is

Settle three things, and state them to the user in one short message:

- **Skill, reference or hook**, by `../../references/rules.md` §Skill, reference
  or hook. A step of an existing skill becomes a reference there; a check a
  script can decide becomes a hook.
- **Which plugin.** An existing plugin whose job it extends, or a new plugin
  only when none fits.
- **Its nearest neighbour.** List the existing skills
  (`grep -r '^description:' --include=SKILL.md <repo>/plugins` and the
  third-party ones in `~/.claude/plugins/cache`) and name the one closest to
  the idea, with what separates them. When one already covers it, say so and
  hand the change to `plugin-maintenance:update`.

Ask with the question tool (AskUserQuestion in Claude Code) when the type or the
plugin is a real choice; otherwise ask in one short message with the options
numbered, and wait. Done when the user has agreed to the type, the plugin
and the boundary with the neighbour.

## 2. Write it

1. **Name** it by `../../references/rules.md` §Skill names.
2. **Body.** Steps in order, each ending on a completion criterion the agent can
   check; reference detail goes in `references/` behind a section pointer
   (`../../references/rules.md` §References). Explain the why of each rule.
   A step that asks, waits on a long run, shows a page or delegates follows
   `../../references/rules.md` §Agent tools: the tool as an example, the
   fallback in full.
3. **Description** by `../../references/rules.md` §Descriptions. Check every
   claim against the body you just wrote.
4. **A new plugin** also needs, besides `skills/`:
   - a neutral `plugin.json` with the same fields as an existing plugin's,
     `interface` included, each written by §Descriptions;
   - `.claude-plugin/plugin.json` and `.codex-plugin/plugin.json`, shaped like
     another plugin's (`sync_manifests.py` keeps existing ones in sync but
     doesn't create them);
   - an entry in each catalog the static check names, shaped like the others;
   - a README row.
5. **Eval case** in `<plugin>/evals/<skill>/`: a self-contained `prompt.md`
   that names no skill and pastes its data inline, and one `llm` grader per
   criterion in `graders/`, each grading an outcome rather than the skill's
   own wording (`plugin-maintenance:audit` §3 has the grader rules).

Done when the static check passes:
`python3 -I <repo>/plugins/plugin-maintenance/skills/audit/scripts/static_check.py <repo>`.

## 3. Test the trigger

The description decides when the skill loads, so test it before shipping.

1. **Probe.** Write about 6 realistic requests to a JSON file
   (`[{"query": "...", "should_trigger": true}]`): half that should load the
   skill, half near-misses that belong to a neighbouring skill. Show them to
   the user, then run:
   `python3 -I <this skill>/scripts/trigger_probe.py <SKILL.md> <requests.json>`.
   Run it as a background command when the agent has one and continue on its
   completion notice (it can take several minutes); otherwise in the
   foreground with the longest timeout.
   It runs the requests through `claude -p`, four at a time (`--jobs`), with
   writes blocked, and counts a load anywhere in the model's first 3 tool calls. A
   model that looks at the repo before loading the skill still passes. An
   `UNSCORED` line is a usage limit or timeout, not a miss: rerun it later.
2. **Optimize only when the probe fails.** Rewrite the description by hand
   against §Descriptions and probe again. When two hand rewrites still fail and
   skill-creator is installed, offer its description optimization: ask with
   the question tool when the agent has one (Run it / Skip), naming the cost of
   up to about 300 model calls in the question; otherwise ask in one message
   and wait. Its scripts need Python 3.10 or newer, and it counts only the
   model's first action, with 10 requests in parallel. So under a usage limit
   it reports misses that a probe would pass: confirm its winner with the
   probe. Check that description against §Descriptions too, because an
   optimizer tends to add trigger phrases that repeat one intent.

Done when the user has seen the trigger results and the final description.

## 4. Ship

Follow `../../references/shipping.md` §Apply on a branch (a new skill or
plugin is a minor bump), then §Open the PR. The PR says what the skill does,
its boundary with the neighbour from step 1, and the trigger results.
