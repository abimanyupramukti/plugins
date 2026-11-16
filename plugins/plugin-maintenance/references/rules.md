# Rules for skills, references and hooks

Three rules every plugin in the marketplace follows. `audit` checks new and
changed skills against them; `update` applies them when it proposes a change.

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
