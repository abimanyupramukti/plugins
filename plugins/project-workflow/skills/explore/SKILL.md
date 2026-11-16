---
name: explore
description: >-
  Use when a project is about finding out what something can do rather than
  building a settled plan — reverse engineering, a device or firmware, an
  unfamiliar system, "find out whether", "can it", "we don't know yet",
  "let's investigate" — or when the user says the docs read like a finished
  plan. Also use when the user asks to record, look up, verify or health-check
  what a project knows — "write this down", "add it to the knowledge base",
  "what do we know about X", "is that confirmed?" — or when a project that
  already has a knowledge base or notebook learns something about its system:
  a test result, something read in code, firmware or docs, a research agent's
  report, "turns out", "the log shows". Not for ordinary command output in a
  debugging session without one. Runs the exploration as a notebook, keeps a
  knowledge base where every claim has a level and evidence, and records a
  decision only when the user makes one.
---

# Explore

An **exploration** finds out what is possible before anything is planned. Its
docs read like a lab notebook: what is known and how, what is still a question,
what might be tried, and the few things the user has chosen. Nothing in it is a
plan until the user decides.

Two records hold it. The **notebook** (`references/notebook.md`) is the working
page of one exploration. The **knowledge base** holds what the project has
learned, as neutral claims with evidence, so any later agent can find a claim
and know how far to trust it. The knowledge base also works on its own, in any
project that keeps one.

Grade and word every claim by `references/evidence.md`, in the notebook, the
knowledge base, a `DECISIONS.md` "Facts checked" line or a chat reply. Read it
before writing the first claim of a session.

## 1. Confirm the mode

Signals of an exploration: no code repo, hardware or firmware, reverse
engineering, and phrasing such as "find out", "can it", "we don't know". With
those signals, propose the mode once through the question tool (AskUserQuestion
in Claude Code): **explore** (notebook) or **build** (`project-workflow:build`
with `DECISIONS.md`). Record the answer as `mode:` in the notebook frontmatter
(`mode: explore (unconfirmed)` when the question tool isn't available, as in a
subagent) and ask again only when the signals change, for example when the user starts
asking for a feature to be built.

A request only to record or look up what a project knows needs no mode: go to
§3.

## 2. Run the loop

Repeat for each open question:

1. **Question.** Write it under Open questions with the next `Q` ID.
2. **Experiment.** Pick the cheapest check that answers it: read code or docs, run
   a read-only command, then a reversible change. A destructive check follows the
   three confirmations in `references/entry-format.md` §Callouts.
3. **Record.** Write the result to the Log, then capture it in the knowledge base
   (§3) with its level and evidence. Replace the Known line with the entry link
   and remove the answered question.
4. **Maybe decide.** If the result gives the user a real choice, ask it through the
   question tool with options and a recommendation. Record only what the user
   chooses, with `reversible`, `rests on` and, for irreversible steps, `bar`.

Ideas are written down as they come up and stay uncommitted until a question or
a decision picks one up.

## 3. Keep the knowledge base

It is reference, not a plan: no opinions, no advice, no steps that do things.
It lives in the project's doc home as `Knowledge/` next to the project's notes
(an Obsidian project folder, a `docs/` folder); with no doc home,
`.context/knowledge/`. `references/entry-format.md` has the index, topic note
and entry templates. Create `Index.md` with the first topic note.

Capture as soon as a finding has a basis. Don't wait to be asked.

1. **Admit or drop.** A finding with evidence or a stated basis is admitted at its
   level. A preference or judgment with nothing observable behind it is dropped,
   or becomes a decision's why in the notebook.
2. **Find the entry.** Read `Index.md`, then the one topic note it points to.
   - The claim exists: add an evidence row, then set the level by
     `references/evidence.md` §Moving between levels (a contradicting device
     test decides; other contradictions make it `disputed`).
   - The claim is narrower or broader than an entry: add new entries and mark the
     old one `superseded` with links.
   - New claim: add an entry with the next free ID, or a new topic note plus its
     index line.
3. **Fill the entry** from `references/entry-format.md` §Entry fields: level,
   environment, evidence row, and `if wrong` for a guess. Add a `[!verify]`,
   `[!danger]` or `[!undo]` callout when the steps are known.
4. **Keep sensitive values in.** Device IDs, serials, PINs and codes stay as they
   are in the knowledge base. Anything that leaves it (a brief to another provider,
   an artifact, a PR, a published page) uses placeholders such as `<GSF_ID>`.
5. **Leave a trail.** Report each write in one reply line ("Added UP-3 to Update
   paths", "UP-5 disproved"). Where the project is in git, the commit message
   carries the same line. Otherwise append it to the project's Log.

Using it:

- Before relying on a claim, read its entry. Before acting on a claim below
  `tested`, or on one whose environment no longer matches, say so and offer to
  verify it.
- Run a `[!danger]` check only after the three confirmations in
  `references/entry-format.md` §Callouts.
- In chat, cite claims by ID and level, by `references/evidence.md` §Writing
  rules.

When the user asks, or after an environment change (firmware update, reset, new
app or dependency version), run the report in `references/health-check.md`.

## 4. Research agents

When a question needs reading at scale (decompiled code, firmware, forums), brief
a research agent with `project-workflow:build`'s `references/agent-brief.md`.
The brief names the `Q` IDs to answer and asks for each finding back as an entry:
claim, level, environment and evidence rows. Capture the report in the knowledge
base (§3) before telling the user what it found.

## 5. Hand over to building

When the exploration turns into building something, move to
`project-workflow:build`. The knowledge base stays where it is.
`DECISIONS.md` rows and agent briefs cite knowledge IDs instead of copying facts,
and open questions that still matter move to its "Still needed" list.
