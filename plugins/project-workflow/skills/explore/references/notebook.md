# Notebook

The working page of an exploration: what is known, what is open, what might be
tried, and what the user chose. It replaces `DECISIONS.md` for exploratory
projects. Claims are graded by `../knowledge/references/evidence.md`.

## Where it lives

In the project's doc home as `Notebook.md` (an Obsidian project folder, a `docs/`
folder). With no doc home, `.context/NOTEBOOK.md`. One notebook per project.

## Template

```markdown
---
mode: explore
updated: 2026-11-14
---
# <Project> – notebook

<One line: what we are trying to find out or achieve.>

## Known
- [[Update paths#^up-3|UP-3]] (tested): a USB stick with update.zip at the root wipes /data.
- [[Launchers#^ln-2|LN-2]] (seen): split screen did not start with a third-party launcher as home.

## Open questions
- Q1 Does Quick update keep /data with a full package?
- Q2 Does split screen work with any launcher other than the vendor one?

## Ideas
- Try split screen with a second third-party launcher as home.

## Decisions
### D4 Stay on the June build for now
- status: accepted
- reversible: yes
- rests on: UP-3, UP-5
- why: the August build has no change the user needs.

> [!undo]- Undo
> 1. Follow the August steps in [[Updates and Firmware]].
```

## Sections

- **Known**: one line per finding: ID linked by its block ID, level, and the claim
  in a few words. Text lives in the entry; this line is a pointer. A
  finding with no entry yet is written in full with its level, until
  `project-workflow:knowledge` records it.
- **Open questions**: phrased as questions, with stable IDs `Q1`, `Q2`. An answered
  question is removed and its answer becomes a knowledge entry. Briefs cite
  question IDs.
- **Ideas**: things that might be tried. No commitment, no owner, no order.
- **Decisions**: only choices the user made out loud. Stable IDs `D1`, `D2`, never
  reused.

## Decision fields

- **status**: `proposed`, `accepted` or `superseded by D<n>`. A superseded
  decision stays, with its link.
- **reversible**: `yes` or `no`. `yes` needs a `[!undo]-` callout; the decision
  counts as reversible only once that undo has been done.
- **undo tested**: the Log line where the undo was done, for example
  `[[Log#2026-11-14]] 15:40`. Missing means the undo is untested.
- **rests on**: the knowledge IDs the choice depends on.
- **bar**: for `reversible: no` only. An irreversible step needs every entry it
  rests on at `tested`, or a tested restore path (for example a backup whose
  restore has been done once). Name what is missing: "blocked until UP-5 is tested
  or BK-2's restore is tested".
- **why**: the user's reason, in their words. Preferences belong here. When the
  notes don't hold the user's words, write `why: not recorded` and ask the user
  once. A quote of an old note is not the user's reason.

When an entry a decision rests on becomes `disputed`, `disproved` or
`superseded`, or drops below `tested` for an irreversible decision, mark the
decision `proposed` again and tell the user.

## Current state

The live state of the thing being explored ("ADB on", "31 packages disabled",
"build 20260624") is a dated snapshot table on the project's hub page, overwritten
each session. It is neither knowledge nor a decision. The health check compares
entries' environments against it.

## Log

The project's Log stays a dated diary of what happened, one line per event. Evidence
rows link to it. Without git, knowledge changes are also logged there.
