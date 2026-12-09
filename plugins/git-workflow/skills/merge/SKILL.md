---
name: merge
description: >-
  Takes uncommitted work or an open PR all the way to merged: branch, commit,
  push, PR, merge with the repo's usual method once no review, check or
  protection rule blocks it, then delete the branch. Use only when the user
  explicitly asks for a merge ("merge it", "automerge", "ship and merge");
  "open a PR", "commit" and "push" stop before it.
---

# Merge: From Changes to a Merged PR

Merging is the one step in this flow that cannot be quietly undone: the
commits land on the shared base, deploy pipelines and release tooling pick
them up, and a revert is a new public commit. So this skill merges **only what
GitHub would let any contributor merge**, and stops with a report everywhere
else.

Everything up to an open PR is `git-workflow:open-pr` (or
`../open-pr/SKILL.md`): branch, atomic commits, push, title, assignee,
labels, template. Follow it in full; this skill adds only the merge and the
cleanup after it.

## 0. Make sure the user asked for a merge

A merge request reads as one: "automerge", "merge it", "merge the PR", or this
skill invoked by name. When it was loaded from anything weaker ("ship this",
"finish up"), ask once before step 1 — "Open a PR for `<branch>` and merge it
into `<base>` when nothing blocks it?" — with the question tool when the agent
has one (AskUserQuestion in Claude Code: `Open and merge` / `Only open a PR`);
otherwise in one message, and wait. A no means hand the request to
`git-workflow:open-pr` and stop there.

## 1. Get to an open PR

```bash
git status --porcelain
git branch --show-current
gh pr view --json number,state,baseRefName -q '"\(.number) \(.state) \(.baseRefName)"' 2>/dev/null
```

| Where you are | Then |
|---|---|
| On the base branch (`main`, `develop`) | `git-workflow:open-pr` creates a branch named for the changes, commits, pushes and opens the PR |
| On another branch, no PR | Keep the branch; `git-workflow:open-pr` commits, pushes and opens the PR |
| On a branch with an `OPEN` PR | Commit anything new with `git-workflow:commit`, skipping its closing "push to update the PR?" question; push, and use that PR |
| On a branch whose PR is `MERGED` or `CLOSED` | Stop and ask: new work does not belong on a finished branch (question tool when the agent has one: `New branch and PR` / `Stop here`; otherwise one message, and wait) |

Go on only once `open-pr`'s "Done when" checks pass. `<n>` is the PR
number and `<base>` its `baseRefName` from here on.

## 2. Pick the merge method the repo uses

```bash
gh api 'repos/{owner}/{repo}' --jq '{squash: .allow_squash_merge, merge: .allow_merge_commit, rebase: .allow_rebase_merge, auto: .allow_auto_merge, deleteOnMerge: .delete_branch_on_merge}'
git log --first-parent --format=%s -10 origin/<base>
```

Use the method recent PRs on `<base>` landed with, if the repo still allows
it:

| `git log --first-parent` subjects | Method |
|---|---|
| `Merge pull request #n from …` | `--merge` |
| `<PR title> (#n)` | `--squash` |
| The branch's own commit subjects, no merge commits | `--rebase` |
| Mixed, or no merged PRs yet | `--squash` if allowed (`open-pr` §3 titles the PR for exactly this), else `--merge`, else `--rebase` |

A `null` setting means this token cannot read it; pick from the history
alone, and let `gh pr merge` refuse a method the repo forbids.

## 3. Check what blocks the merge

```bash
gh pr view <n> --json mergeStateStatus,mergeable,reviewDecision,isDraft,statusCheckRollup \
  -q '{state: .mergeStateStatus, mergeable, review: .reviewDecision, draft: .isDraft,
       checks: [.statusCheckRollup[] | "\(.name // .context): \(.conclusion // .state // .status)"]}'
```

GitHub computes `mergeStateStatus` in the background, so right after a push it
is often `UNKNOWN`. Re-read it every few seconds, up to about half a minute,
in one bounded loop (in the background when the agent can run one) before
deciding.

| What it shows | Then |
|---|---|
| `CLEAN` or `HAS_HOOKS` | Merge (step 4) |
| `BEHIND` | Catch up with `git-workflow:sync`, push, read again |
| `BLOCKED` or `UNSTABLE`, and checks still `PENDING` / `QUEUED` / `IN_PROGRESS`, no review needed | Arm auto-merge (step 4) |
| `BLOCKED` with `review` `REVIEW_REQUIRED` or `CHANGES_REQUESTED` | Stop: a person has to review |
| A check `FAILURE`, `ERROR`, `TIMED_OUT`, `CANCELLED` or `ACTION_REQUIRED` | Stop: name the failing checks |
| `DIRTY` (`mergeable` is `CONFLICTING`) | Stop: conflicts with `<base>`; offer `git-workflow:sync` |
| `DRAFT` or `draft` is `true` | Stop: the author marked it not ready |
| `BLOCKED` for any other reason | Stop: a ruleset or protection rule this skill cannot see |

`UNSTABLE` with every check finished means a check that is not required
failed. GitHub allows the merge, but a red check is still a signal: stop and
let the user decide, with the question tool when the agent has one (`Merge
anyway` / `Leave it open`); otherwise ask in one message, and wait.

**Never unblock it yourself.** No `gh pr merge --admin`, no
`gh pr ready`, no dismissing reviews or approving your own PR, no editing
branch protection or rulesets, no `--no-verify` or skipped checks. Each of
those turns "nothing blocks it" into "I removed what blocked it". A stop is a
finished run, not a failure: report it (step 5) and leave the PR open.

## 4. Merge and delete the branch

First count the worktrees, because that decides how the branch is deleted:

```bash
git worktree list
```

`gh pr merge --delete-branch` deletes the local branch too, and to do that it
checks out `<base>` here. When this checkout is one of several worktrees
(Conductor, `git worktree add`), `<base>` is usually checked out in
another one, so the switch fails, and switching would pull the workspace out
from under the app that made it. So:

| Situation | Command |
|---|---|
| Ready, one worktree | `gh pr merge <n> --<method> --delete-branch` |
| Ready, several worktrees | `gh pr merge <n> --<method>`, then `git push origin --delete <branch>` unless `deleteOnMerge` is `true` |
| Checks pending, `auto` is `true` | `gh pr merge <n> --<method> --auto` |
| Checks pending, `auto` is not `true` | `gh pr checks <n> --watch --required` as a background command when the agent has one, continuing on its completion notice; otherwise in the foreground with the longest timeout. Never your own `sleep` loop. Then back to step 3 |

A base that uses a merge queue needs no method: `gh pr merge <n>` adds the PR
to the queue, or arms auto-merge until the checks pass. Treat that like
`--auto`.

With several worktrees, leave the local branch and the worktree as they are;
the app that created the worktree removes both when the user archives it. A
worktree an agent created in `.context/worktrees/<branch-slug>` has no app to
remove it: once its `git status` is clean, run `git worktree remove <path>`
from the main checkout and delete the local branch.

Auto-merge merges later, after this session may have ended, so nothing local
is cleaned up by it. The remote branch goes with the merge only when
`deleteOnMerge` is `true`; otherwise tell the user it stays until they delete
it (`git push origin --delete <branch>`). When the agent can watch a PR past
the session (a PR watch), offer to watch the auto-merge; otherwise the report
says to check the PR later.

## 5. Report

One short message:

- The PR URL, and its state: merged (with the merge commit), auto-merge armed,
  or stopped.
- When stopped: the exact blocker from step 3 (which review, which checks,
  which conflict) and what would clear it. Who clears it is up to the user.
- What was cleaned up and what was left: remote branch, local branch,
  worktree, and why each was kept.

## Done when

```bash
gh pr view <n> --json state,mergedAt,mergeCommit,autoMergeRequest \
  -q '{state, mergedAt, commit: .mergeCommit.oid, auto: (.autoMergeRequest != null)}'
git ls-remote --heads origin <branch>
```

- `state` is `MERGED`, or `auto` is `true`, or the run stopped at a blocker
  from step 3 and the user knows which one.
- After a merge, `git ls-remote` prints nothing, or the user knows why the
  remote branch is still there.
- With one worktree, the checkout is on `<base>`, up to date, and the merged
  branch is gone from `git branch`. With several, the checkout is untouched.
- No `--admin`, `gh pr ready`, review dismissal or protection change happened
  in the run.
