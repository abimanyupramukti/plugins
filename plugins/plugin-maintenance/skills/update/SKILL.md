---
name: update
description: >-
  Turns lessons from a working session into general changes to the user's own
  plugin skills, with no project facts, and opens a PR in the marketplace repo
  after approval. Use when the user says "add this to the skill", "the skill
  should have told you that" or "capture this session into the plugin", when
  they correct a behaviour a plugin skill caused or should have prevented, or
  to apply changes chosen in a plugin audit.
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

## 2. Sort each lesson

Each lesson goes to exactly one place, so two copies can't drift apart:

- **an existing skill** of the user's plugins (list them:
  `ls <repo>/plugins/*/skills/`; read the candidate `SKILL.md`);
- **a new skill or plugin**, only when no skill covers it: make it with
  `plugin-maintenance:create`, which decides between a skill, a reference and
  a hook;
- **a rule for one project**: hand it to `project-workflow:enforce`, which
  writes the rule and its check;
- **how the agent writes or works everywhere**: the user's global instruction
  files, changed only the way those files say;
- **not a rule**: a fact about this one project stays in its `CLAUDE.md`,
  memory, `.context/DECISIONS.md`, notebook or knowledge base. Say so and skip it.

Only the user's own marketplace plugins are edited, never third-party ones.

## 3. Generalize, then propose

Rewrite each lesson as a general rule with its reason. **No project facts in
skills**: no project or app names, people, hosts, IPs, keys, data, file
paths from the project, or quotes that identify it. Use neutral examples
("a family app", "a reader app").

A change to a description follows `../../references/rules.md` §Descriptions,
and a step that asks, waits, shows or delegates follows §Agent tools.

Propose with the question tool (AskUserQuestion in Claude Code; multi-select),
one option per change: `<plugin>:<skill>: <the change in one line>`. Put the
exact wording in the option's description or preview. Without a question tool,
list the same `<plugin>:<skill>: <change>` lines numbered, with the wording
under each, ask which numbers to apply (several may be picked), and wait.
Either way, also ask whether there is anything else they want captured (the
question's free-text answer, or one line after the list).

## 4. Apply on a branch

Follow `../../references/shipping.md` §Apply on a branch.

## 5. Open the PR, never merge

Follow `../../references/shipping.md` §Open the PR. Describe each change with
the session lesson behind it, generalized.
