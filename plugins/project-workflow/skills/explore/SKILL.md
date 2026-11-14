---
name: explore
description: >-
  Use when a project is about finding out what something can do rather than
  building a settled plan — reverse engineering, a device or firmware, an
  unfamiliar system, "find out whether", "can it", "we don't know yet",
  "let's investigate" — or when the user says the docs read like a finished
  plan. Runs the exploration as questions, experiments and findings in a
  notebook, and records a decision only when the user makes one.
---

# Explore

An **exploration** finds out what is possible before anything is planned. Its
docs read like a lab notebook: what is known and how, what is still a question,
what might be tried, and the few things the user has chosen. Nothing in it is a
plan until the user decides.

Read `references/notebook.md` before writing the notebook. Findings go into the
knowledge base through `project-workflow:knowledge`; both grade claims by
`../knowledge/references/evidence.md`.

## 1. Confirm the mode

Signals of an exploration: no code repo, hardware or firmware, reverse
engineering, and phrasing such as "find out", "can it", "we don't know". With
those signals, propose the mode once through the question tool (AskUserQuestion
in Claude Code): **explore** (notebook) or **build** (`project-workflow:build-feature`
with `DECISIONS.md`). Record the answer as `mode:` in the notebook frontmatter
(`mode: explore (unconfirmed)` when the question tool isn't available, as in a
subagent) and ask again only when the signals change, for example when the user starts
asking for a feature to be built.

## 2. Run the loop

Repeat for each open question:

1. **Question.** Write it under Open questions with the next `Q` ID.
2. **Experiment.** Pick the cheapest check that answers it: read code or docs, run
   a read-only command, then a reversible change. A destructive check follows the
   three confirmations in `../knowledge/references/entry-format.md`.
3. **Record.** Write the result to the Log, then let `project-workflow:knowledge`
   capture it with its level and evidence. Replace the Known line with the entry
   link and remove the answered question.
4. **Maybe decide.** If the result gives the user a real choice, ask it through the
   question tool with options and a recommendation. Record only what the user
   chooses, with `reversible`, `rests on` and, for irreversible steps, `bar`.

Ideas are written down as they come up and stay uncommitted until a question or
a decision picks one up.

## 3. Research agents

When a question needs reading at scale (decompiled code, firmware, forums), brief
a research agent with `project-workflow:build-feature`'s `references/agent-brief.md`.
The brief names the `Q` IDs to answer and asks for each finding back as an entry:
claim, level, environment and evidence rows. Capture the report through
`project-workflow:knowledge` before telling the user what it found.

## 4. Hand over to building

When the exploration turns into building something, move to
`project-workflow:build-feature`. The knowledge base stays where it is.
`DECISIONS.md` rows and agent briefs cite knowledge IDs instead of copying facts,
and open questions that still matter move to its "Still needed" list.
