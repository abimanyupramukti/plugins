# Rules for skills, references and hooks

The rules every plugin in the marketplace follows. `create` applies them to a
new plugin or skill, `update` when it proposes a change, and `audit` checks
new and changed skills against them.

## Contents

- Skill, reference or hook
- Skill names
- Descriptions
- References
- Agent tools

## Skill, reference or hook

Each piece of guidance goes in the cheapest place that still works:

| Make it a… | When | Cost |
|---|---|---|
| **Skill** | Users ask for it directly (it has its own trigger) and it needs judgment | One entry in the skill list, paid in every session |
| **Reference** | Only another skill ever loads it | Nothing until a skill reads it |
| **Hook** | A script can decide it: run a linter, check a field, block a command | Nothing in context, and it runs every time |

Why: the skill list has a budget (about 1% of the context window in Claude
Code). Over budget, the descriptions of the least-used skills are dropped and
those skills stop triggering reliably. A rule that must hold every time is
safer in a hook, because an agent can skip a step in a skill but not a hook.

Test before adding a skill: would someone ask for this by itself? If it is
only ever a step inside another skill's job, it is a reference. If a script
can say pass or fail, it is a hook, with the judgment part left in the skill.

## Skill names

Name a skill with a brief verb: one word when `<plugin>:<verb>` already says
what it does (`git-workflow:commit`, `app-store-connect:submit`). Add an object
only when the verb alone is vague or means something else in that plugin
(`git-workflow:open-pr`, `app-store-connect:manage-signing`). Use one pattern
across the whole collection.

Why: the skill list always keeps names, even when it drops descriptions, so the
name alone has to say what the skill does. Users also type names as commands,
and a verb reads as one. Mixed patterns (verbs, nouns, gerunds) make skills
harder to find and to tell apart. The plugin name is shown in front of every
skill, so repeating it in the skill name adds length, not meaning.

## Descriptions

A skill's `description` is the trigger: the model reads it to decide whether
to load the skill. A plugin's `description` and its `interface` fields
(`shortDescription`, `longDescription`, `defaultPrompt`) are what a person
reads when choosing the plugin. Aim for clear and accurate; cut repetition,
never content.

- **What, when, where it ends.** Open a skill description with what the skill
  does and anything it guarantees ("with an explicit yes before each change").
  Then say when to use it: one example request per distinct intent, plus the
  situations where the user does not name the skill. End with the neighbouring
  skill that takes over, when one shares the trigger.
- **One trigger per intent.** Quote a request only when it means something the
  other quotes don't; three ways of saying "the build failed" are one trigger.
- **True to the body.** Every claim matches the skill's steps or the code.
  Read them before writing, and update the description when they change.
- **Categories, not copies.** When the instances live in another file of the
  repo (profiles, the skills a hook names, an MCP server's tools), name the
  category and let that file hold the list.
- **Capabilities, not product names.** Describe a dependency by what it needs:
  "agents that run plugin hooks", "the team's issue tracker". When the code
  itself supports only certain products, prefer making it general; until then,
  name them, so the limit stays visible.
- **Written for the reader.** Plugin fields say what the plugin does for the
  person installing it. How the files are shared across agents and adapters
  belongs in the README. Example prompts are requests a user would type.

Why: descriptions load in every session, so each word costs context and a
repeated trigger costs the most. A list copied from another file, or a product
name, goes stale the day that file or product changes, and a description that
no longer matches the skill loads it for the wrong requests. The static check
catches a word split across two lines of a description.

## References

- Every pointer to a reference names the file and the section:
  `references/<file>.md §<section>`. The section must match a heading there.
- A reference over 100 lines opens with a contents list of its sections.
- A reference over 250 lines gets split, so one read covers one topic.
- Keep pointers one level deep: a skill points at references; references don't
  send the reader on to a third file for the core of the answer.

Why: an agent reads what a pointer names. A section pointer means one short
read instead of a whole file, and a contents list lets an agent that previews
a long file see what is in it. Routing tables plus grep are exact and cost
nothing to maintain, so references get no vector index or embeddings, which
add setup, go stale silently and can miss an exact rule.

The static check (`skills/audit/scripts/static_check.py`) enforces the pointer,
contents-list and size rules.

## Agent tools

When a step needs one of the jobs below, name the job and use the agent's own
tool for it when it has one; the step must still work when it has none.
Write each such step as "with <job> tool when the agent has one (example);
otherwise <plain fallback>".

| Job | Tool when the agent has one (examples) | Fallback |
|---|---|---|
| Ask a closed question (2–4 known answers, a yes/no gate, picking from a list) | the question tool (AskUserQuestion in Claude Code; multi-select for picking several) | ask in one short message, options numbered, and wait |
| Ask an open question (a reason, a name, a pasted link) | none: plain text | the same |
| Collect a secret (token, password) | the private secret-input tool, delivered to a file read only inside the command (`request_secret` in T3 Code) | the user saves it to a file; never in chat |
| Show long text mid-turn (a draft over a screen long) | the show-to-user tool (`send_to_user` in T3 Code) | print it in the reply |
| Show a page | the preview tool (`html_preview` in T3 Code) | `open <path>` on macOS, or give the path |
| Wait on work that may outlast a foreground shell (builds, CI, eval runs) | a background command, continuing when its completion notice arrives (in T3 Code, also `t3_background_wait`) | foreground with the longest timeout; if it still can't fit, shrink the job and report what's left |
| Track a multi-step run | the task list (TaskCreate/TaskUpdate in Claude Code, `update_plan` in Codex), as the agent's own tracking only | follow the step numbers |
| Delegate | the subagent tool (Agent in Claude Code, `delegate_task` in T3 Code); independent ones in one turn, in the background | do it yourself, one at a time |

- Never wait with a `sleep` or poll loop, or "check back later". A bounded
  wait of under a minute may run in one command.
- A subagent has no question tool: it reports a needed decision back instead
  of asking, and it never runs a step that needs the user's yes.
- A task list never replaces a record the skill already keeps (plan file,
  `.progress.json`, living plan); a skill that has one doesn't mirror it.
- Keep the literal word or phrase a gate or grader keys on ("commit", "wait",
  "one option per group"); the tool adds a way to answer, not a new rule.
- Offer a schedule that outlives the session (cloud schedule, PR watch) only
  for waits of hours or days; session-bound wake-ups die with the session.

Why: a typed "looks good" is ambiguous where a picked option is not; a
foreground shell kills long jobs mid-run; polling spends turns and context.
Skills are shared by agents with different tools, so the tool is an example
and the fallback is the rule that always holds.
