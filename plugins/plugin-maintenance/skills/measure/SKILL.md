---
name: measure
description: >-
  Scores how the user's agent workflow performed in their real sessions (time
  waited per request, check rounds, interruptions, corrections, limit hits),
  compares it with an earlier run, and ranks what to improve, turning repeated
  skill failures into eval cases. Changes no skill or rule without a yes. Use
  for "is my workflow getting better?", "what should I improve next?", or to
  see whether a changed rule or skill helped. Whether one skill is still
  correct or needed is plugin-maintenance:audit; picked changes go to
  plugin-maintenance:update.
---

# Measure the workflow

A rule that reads well can still fail to change a session. Score the sessions
the same way each time, so a change shows up as a number that moved.

The marketplace repo is `~/Documents/Workspaces/plugins` unless the user names
another. Runs are saved in its `.context/research/workflow-scores/`, one
`YYYY-MM-DD.json` and one `YYYY-MM-DD.md` per run, named by the window's end.
Check that git ignores `.context/` there, since reports describe private work.

## 1. Score

Pick the window: the 7 days up to 00:00 today, unless the user names a
period or a change to judge. Then run, comparing with the newest saved run whose
window ended at or before this one's start. Write to a temporary file and move it
into the runs folder only when the command succeeds, so a failed run leaves no
empty file behind:

```bash
node <plugin>/scripts/session-stats.mts --days 7 --until <end, ISO date with time zone> \
  --compare <saved run>.json > <temporary file>
```

It reads every recent transcript, usually in under a minute, and uses no model.

- **No earlier run, or one the script refuses to compare:** score the
  window before this one first, with an earlier `--until`, and compare with that.
- **Judging one change:** use equal windows just before and just after the date
  it landed. Say so when too few days have passed since.

Done when the new file has a `comparison`.

## 2. Read the scores

`comparison.scores` holds before, now and change for each score. Lower is better,
except for `questionMinutesPerRequest`, which is context: it grows when the user
answers late or when questions move from plain text to a dialog. Per-request
scores allow for a busier week, but not for a different kind of work, so before
calling a move real:

- compare `requests` on both sides, and `requestsWithChecks` for the check-round
  scores; under about 50 on either side, report the move as a hint;
- look for one session or one long job behind it in `requestSamples.slowest`;
- check that nothing else changed in the same window (a model release, a new
  machine rule). When something did, name both causes.

A request is a message the user typed that started a turn; one sent while the
agent worked belongs to the running request. Agent briefs, notices and scripted
runs are left out. Waiting leaves out open questions, plans waiting for approval,
idle time with no background work, and any two hours or more in which no session
did anything, such as a sleeping machine. Check rounds include subagents' checks.
Not measured, so say it in the report: permission prompts (they count as
waiting), checks inside threads the work was delegated to, and coding agents
other than Claude Code.

## 3. Read the evidence

Run the same command again with `--text` and without `--compare`, into a
temporary file outside the repo, because it holds message excerpts.

1. **Corrections.** For each entry in `requestSamples.followedUp`, decide from
   `asked` and `next` whether the next message corrects the agent: it undoes,
   repeats or complains about the result. A new task, an answer or a refinement
   the user could not have asked for earlier is not one. Report
   corrections / entries read. The sample is small, so treat a change of a few
   entries as noise.
2. **Causes.** For the slowest requests, the corrections and
   `flaggedSessions`, open the transcript around `askedAt` and find what went
   wrong. Read about 15 at most, worst first; a standard-tier agent can read
   each one when there are many.
3. **Group** them by cause. A cause seen in two or more sessions is a finding;
   one seen once is a note.

For each finding say which it is, because the fix differs: a rule is
**missing**, a rule exists but was **not followed**, a skill **did not load**,
or a rule **caused** it. A rule that is not followed needs a hook or a shorter
rule, not a second copy.

## 4. Report

Write `YYYY-MM-DD.md` with the scores, the correction count, the findings with
their session ids, and what could not be measured. Paraphrase; quote no
messages. Then show the user:

1. a table of score, before, now and whether the move is real;
2. the findings, ranked by time lost, or by count when time is unknown, at most
   five:

| Finding | Kind | Evidence | Proposed change | Score it should move |
|---|---|---|---|---|

The last column is what the next run checks. Also say whether the changes picked
in the previous report moved the score they named, and propose removing one that
did not.

## 5. Turn findings into changes and cases

Ask which findings to act on (one option per finding, several may be picked),
and wait. For each picked one:

- **A skill failed:** on a branch made as `../../references/shipping.md` §Apply on
  a branch says, add an eval case that reproduces the failure, in
  `plugins/<plugin>/evals/<skill>/` or, when that case exists,
  `plugins/<plugin>/evals/<skill>-<topic>/`. Rewrite the request with invented
  names and data, never the user's own. Follow the grader rules in
  `../audit/SKILL.md` §3, and run the case against the unchanged skill: it has
  to fail there, or it does not test the failure. Then hand the skill change to
  `plugin-maintenance:update` on that same branch; it is done when the case passes.
- **A rule needs a hook, or no skill covers the failure:** hand it to
  `plugin-maintenance:create`.
- **A global rule or setting:** show the change as a diff and let the user
  apply or approve it the way those files say. An eval run doesn't load the
  user's own instructions, so no case can prove it; the next run's score does.
- **One project's rule:** hand it to `project-workflow:enforce`.

Record the picked changes and the date each landed in the run's `.md`, so the
next run can judge them.
