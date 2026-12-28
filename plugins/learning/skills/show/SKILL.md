---
name: show
description: >-
  Opens or updates a topic's learning page: a lesson with figures the user
  plays, where each figure asks for a guess first and explains only after they
  have watched. Ideas they haven't tried stay open questions. Use for "show me
  what I know about X", "open my X page", "add this to my learning page", and
  when learning:teach reaches an idea worth seeing. It never starts a lesson:
  that is learning:teach. Plans, evidence and other documents go to
  visuals:render.
---

# Show

A learning page is for acting on, not for reading. It asks before it tells, and
the answer comes from what the learner sees happen.

The page is a `lesson` document built by `visuals:render`. When that skill isn't
available, say the page needs the `visuals` plugin, give the status from step 1
in the chat, and stop.

## 1. Find the topic

Look for its folder (`../../references/page.md` §Files), and get each concept's
status and next check:

```bash
node "<this skill's directory>/../../scripts/concepts.mts" list "<notes folder>"
```

- **The page exists and nothing new was learned:** go to step 3.
- **New answers came from a session:** update it in step 2.
- **No page:** build one from the topic's concept notes. An idea with a labelled
  evidence line (`../../references/records.md` §Evidence line) is tried. One
  without is an open question only. When there are no notes on the topic either,
  say so, offer to teach it, and stop.

## 2. Write the lesson

Follow `../../references/page.md` §From an idea to a figure and §Only what was
tried. Take answers from the session, the evidence lines or the note's one-line
summary, and old beliefs only from what the learner said. When none of them
holds the answer, leave the idea as a question.

## 3. Build, play, show

Build it with `visuals:render`, and follow its rules for the `sim` block. Play
every mode of every figure yourself and fix what is wrong in the lesson or the
scene, never in the built page. Check that no title, label or header line gives
an answer away.

Then show the page, and say in one line per concept its status and next check.

Done when the page is in front of the user and you have played every figure.
Don't ask the page's questions in the chat, unless a teaching session is running.
