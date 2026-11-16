---
name: knowledge
description: >-
  Use when the user asks to record, look up, verify or health-check what a
  project knows — "write this down", "add it to the knowledge base", "what do
  we know about X", "is that confirmed?" — or when a project that already has a
  knowledge base or an exploration notebook learns something about its system
  or device: a test result, something read in code, firmware or docs, a
  research agent's report, "turns out", "the log shows". Not for ordinary
  command output in a debugging session without one. Keeps a per-project
  knowledge base where every claim has a level and evidence, and makes agents
  cite claims by ID in chat.
---

# Knowledge

A **knowledge base** holds what a project has learned, as neutral claims with
evidence, written so any later agent can find a claim and know how far to trust
it. It is reference, not a plan: no opinions, no advice, no steps that do things.

Grade and word every claim by `references/evidence.md`. Read it before writing
the first entry of a session.

## Where it lives

In the project's doc home: `Knowledge/` next to the project's notes (an Obsidian
project folder, a `docs/` folder). With no doc home, `.context/knowledge/`.
`references/entry-format.md` has the index, topic note and entry templates.
Create `Index.md` with the first topic note.

## Capture

Capture as soon as a finding has a basis. Don't wait to be asked.

1. **Admit or drop.** A finding with evidence or a stated basis is admitted at its
   level. A preference or judgment with nothing observable behind it is dropped,
   or becomes a decision's why in the notebook.
2. **Find the entry.** Read `Index.md`, then the one topic note it points to.
   - The claim exists: add an evidence row, then set the level by the rules in
     evidence.md (a contradicting device test decides; other contradictions make
     it `disputed`).
   - The claim is narrower or broader than an entry: add new entries and mark the
     old one `superseded` with links.
   - New claim: add an entry with the next free ID, or a new topic note plus its
     index line.
3. **Fill the entry** from entry-format.md: level, environment, evidence row, and
   `if wrong` for a guess. Add a `[!verify]`, `[!danger]` or `[!undo]` callout when
   the steps are known.
4. **Keep sensitive values in.** Device IDs, serials, PINs and codes stay as they
   are in the knowledge base. Anything that leaves it (a brief to another provider,
   an artifact, a PR, a published page) uses placeholders such as `<GSF_ID>`.
5. **Leave a trail.** Report each write in one reply line ("Added UP-3 to Update
   paths", "UP-5 disproved"). Where the project is in git, the commit message
   carries the same line. Otherwise append it to the project's Log.

If the project also has a notebook (`project-workflow:explore`), replace the
finding's Known line there with a link to the entry ID.

## Using it

- Before relying on a claim, read its entry. Before acting on a claim below
  `tested`, or on one whose environment no longer matches, say so and offer to
  verify it.
- Run a `[!danger]` check only after the three confirmations in entry-format.md.
- In chat, cite claims by ID and level, by the writing rules in evidence.md.

## Health check

When the user asks, or after an environment change (firmware update, reset, new
app or dependency version), run the report in `references/health-check.md`.
