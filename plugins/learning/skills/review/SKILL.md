---
name: review
description: >-
  Checks what the user still knows, in about 10 minutes: asks about the concepts
  that are due, mixed across topics and without naming the concept first, adds up
  to two old untested notes, and updates each status after a yes. Use for "what
  should I review?", "quiz me on what I learned", "is anything due?" or "do I
  still know X?". Learning something new goes to learning:teach.
---

# Review

An idea counts as known only when the learner recalls it on a later day, without
a hint. This is that check. It isn't a lesson.

## 1. Get the list

Find the notes folder by `../../references/records.md` §The notes folder, and
read its guide. Then run:

```bash
node "<this skill's directory>/../../scripts/concepts.mts" review "<concept notes folder>"
```

- **The user named a concept or a topic** ("do I still know X?"): run `list`
  instead of `review`, pick the notes that match, and ask about them even when
  nothing is due. The rest of this section doesn't apply.
- Add `--skip "<topic>"` for each topic the folder's guide says has its own
  review.

It prints the `due` concepts, oldest first, then up to two `untested` notes from
topics a session has started. When nothing is printed as due or untested, say so,
give the earliest date `list` prints, and stop.

Take at most six, about 10 minutes. Say how many there are and that "stop" works
at any time. Don't list their names, because a name is a hint.

## 2. Ask

Read `../../references/questioning.md` in full. Then, for each concept, with
neighbours from different topics when you can:

1. Ask one question that needs the idea, without naming it. Use a new case, not
   the one in the note's evidence.
2. When the last line is `shifted` or `wrong`, ask about exactly that point.
3. Label the answer by `../../references/questioning.md` §Pace. A right answer
   moves on at once.
4. After a miss, ask one narrow question. If that misses too, explain it in a few
   lines and move on. A miss that needed the explanation is `wrong`,
   because no right answer follows it here. One they corrected themselves is `shifted`, or `reasoned` when they had only left something out.

Don't open the topic's page before the answers, because it holds them.

## 3. Save

Save by `../../references/records.md` §Before writing. Ask once, and wait. Then
say what moved up, what comes back and when, and offer `learning:teach` for an
idea that was missed twice in different sessions.
