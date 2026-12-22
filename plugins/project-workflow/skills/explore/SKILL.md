---
name: explore
description: >-
  Runs a find-out-what's-possible project as a lab notebook and keeps a
  knowledge base where every claim has a level and evidence. Use for reverse
  engineering, firmware, unfamiliar systems, "can it…?", "we don't know yet";
  when asked to record, look up or verify what a project knows ("add it to the
  knowledge base", "is that confirmed?"); after an environment change such as
  a firmware update, to check which claims need verifying; or when a project
  with a knowledge base learns something. Not for routine command output in
  an ordinary debugging session. When the exploration turns into building,
  project-workflow:build takes over.
---

# Explore

An **exploration** finds out what is possible before anything is planned, and
nothing in it is a plan until the user decides. Two records hold it:

- the **notebook** (`references/notebook.md`), the working page of one
  exploration: what is known, open questions, ideas and the user's decisions;
- the **knowledge base**, what the project has learned, as neutral claims with
  evidence, so a later agent knows how far to trust each one. It also works on
  its own, in any project that keeps one.

Grade and word every claim by `references/evidence.md`, in the notebook, the
knowledge base, a `DECISIONS.md` "Facts checked" line or a chat reply. Read it
before writing the first claim of a session.

## 1. Confirm the mode

Signals of an exploration: no code repo, hardware or firmware, reverse
engineering, and phrasing such as "find out", "can it", "we don't know". On
those signals, propose the mode once: **explore** (notebook) or **build**
(`project-workflow:build` with `DECISIONS.md`). Record the answer as `mode:` in
the notebook frontmatter (`mode: explore (unconfirmed)` when the user can't be
asked, as in a subagent) and ask again only when the signals change, for example
when the user starts asking for a feature to be built.

A request only to record or look up what a project knows needs no mode: go to
§3.

## 2. Run the loop

Repeat for each open question:

1. **Question.** Write it under Open questions with the next `Q` ID.
2. **Experiment.** Run the cheapest check that answers it, in this order of
   preference: read code or docs, run a read-only command, make a reversible
   change. A destructive check needs the three confirmations in
   `references/entry-format.md` §Callouts.
3. **Record.** Write the result to the Log, then capture it in the knowledge base
   (§3) with its level and evidence. Replace the Known line with the entry link
   and remove the answered question.
4. **Maybe decide.** If the result gives the user a real choice, ask it, with
   options and a recommendation, and wait. Record only what the user chooses, with
   `reversible`, `rests on` and, for irreversible steps, `bar`.

Ideas are noted as they come up and carry no commitment until a question or a
decision picks one up.

## 3. Keep the knowledge base

It is reference, not a plan: no opinions, no advice, and no how-to steps beyond
an entry's verify and undo callouts.
It lives in the project's doc home as `Knowledge/` next to the project's notes
(an Obsidian project folder, a `docs/` folder); with no doc home,
`.context/knowledge/`. `references/entry-format.md` has the index, topic note
and entry templates. Create `Index.md` with the first topic note.

Capture a finding as soon as it has a basis, without waiting to be asked.

1. **Admit or drop.** A finding with evidence or a stated basis is admitted at its
   level. A preference or judgment with nothing observable behind it is dropped,
   or becomes a decision's why in the notebook.
2. **Find the entry.** Read `Index.md`, then the one topic note it points to.
   - The claim exists: add an evidence row, then set the level by
     `references/evidence.md` §Moving between levels (a newer device test
     overrides other methods; other contradictions, two device tests included,
     make it `disputed`).
   - The claim is narrower or broader than an entry: add new entries and mark the
     old one `superseded` with links.
   - New claim: add an entry with the next free ID, or a new topic note plus its
     index line.
3. **Fill the entry** from `references/entry-format.md` §Entry fields: level,
   environment, evidence row, and `if wrong` for a guess. Add a `[!verify]`,
   `[!danger]` or `[!undo]` callout when the steps are known.
4. **Keep sensitive values in.** Device IDs, serials, PINs and codes stay as
   they are in the knowledge base. Anything that leaves it (a brief to another
   provider, an artifact, a PR, a published page) uses placeholders such as
   `<GSF_ID>`.
5. **Leave a trail.** Report each write in one reply line ("Added UP-3 to Update
   paths", "UP-5 disproved"). In a git repo, the commit message carries the same
   line; otherwise append it to the project's Log.

Using it:

- Before relying on a claim, read its entry. Before acting on a claim below
  `tested`, or on one whose environment no longer matches, say so and offer to
  verify it.
- Run a `[!danger]` check only after the three confirmations in
  `references/entry-format.md` §Callouts.
- In chat, cite claims by ID and level, by `references/evidence.md` §Writing
  rules.

Run the report in `references/health-check.md` when the user asks, and offer it
after an environment change (firmware update, reset, new app or dependency
version).

## 4. Research agents

When a question needs reading at scale (decompiled code, firmware, forums),
launch a read-only research agent, briefed as in
`../build/references/agent-brief.md` §4. The brief names the `Q` IDs to answer
and asks for each finding back as an entry (claim, level, environment, evidence
rows). Capture the report in the knowledge base (§3) before telling the user
what it found.

## 5. Hand over to building

When the exploration turns into building something, move to
`project-workflow:build`. The knowledge base stays where it is.
`DECISIONS.md` rows and agent briefs cite knowledge IDs instead of copying facts,
and open questions that still matter move to the "Still needed" list in
`DECISIONS.md`.
