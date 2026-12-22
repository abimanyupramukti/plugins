---
name: merge
description: >-
  Takes uncommitted work or an open PR all the way to merged: branch, commit,
  push, PR, then merge with the repo's usual method once no review, check or
  protection rule blocks it (arming auto-merge while checks run, never
  bypassing a block) and delete the branch. Use only when the user explicitly
  asks for a merge ("merge it", "automerge", "ship and merge"); "open a PR",
  "commit" and "push" stop before it.
---

# Merge: From Changes to a Merged PR

Merging cannot be quietly undone: deploy pipelines and release tooling pick up
the commits on the shared base, and a revert is a new public commit. So this
skill merges **only what GitHub would let any contributor merge** and otherwise
stops with a report.

Everything up to an open PR is `git-workflow:open-pr` (or
`../open-pr/SKILL.md`): branch, atomic commits, push, title, assignee, labels,
template. Follow it in full; this skill adds only the merge and cleanup.

## 0. Make sure the user asked for a merge

A merge request is "automerge", "merge it", "merge the PR", or this skill
invoked by name. When loaded from anything weaker ("ship this", "finish up"),
ask once before step 1 — "Open a PR for `<branch>` and merge it
into `<base>` when nothing blocks it?" (`Open and merge` / `Only open a PR`) —
and wait. A no hands the request to `git-workflow:open-pr`, then stops.

## 1. Get to an open PR

```bash
git status --porcelain
git branch --show-current
gh pr view --json number,state,baseRefName -q '"\(.number) \(.state) \(.baseRefName)"' 2>/dev/null
```

| Where you are | Then |
|---|---|
| On the base branch (`main`, `develop`) | `git-workflow:open-pr` creates a branch named for the changes, commits, pushes and opens the PR |
| On another branch, no PR | `git-workflow:open-pr` commits, pushes and opens the PR on it |
| On a branch with an `OPEN` PR | Commit anything new with `git-workflow:commit`, skipping its closing "push to update the PR?" question; push, and use that PR |
| On a branch whose PR is `MERGED` or `CLOSED` | Stop and ask: new work does not belong on a finished branch (`New branch and PR` / `Stop here`), and wait |

Go on only once the "Done when" checks of `git-workflow:open-pr` pass. From
here, `<n>` is the PR number and `<base>` its `baseRefName`.

## 2. Pick the merge method the repo uses

```bash
gh api 'repos/{owner}/{repo}' --jq '{squash: .allow_squash_merge, merge: .allow_merge_commit, rebase: .allow_rebase_merge, auto: .allow_auto_merge, deleteOnMerge: .delete_branch_on_merge}'
git log --first-parent --format=%s -10 origin/<base>
```

Use the method recent PRs on `<base>` were merged with, if still allowed:

| `git log --first-parent` subjects | Method |
|---|---|
| `Merge pull request #n from …` | `--merge` |
| `<PR title> (#n)` | `--squash` |
| The branch's own commit subjects, no merge commits | `--rebase` |
| Mixed, or no merged PRs yet | `--squash` if allowed (`git-workflow:open-pr` §3 titles the PR for this), else `--merge`, else `--rebase` |

A `null` setting means the token cannot read it; pick from the history alone
and let `gh pr merge` refuse a forbidden method.

## 3. Check what blocks the merge

```bash
gh pr view <n> --json mergeStateStatus,mergeable,reviewDecision,isDraft,statusCheckRollup \
  -q '{state: .mergeStateStatus, mergeable, review: .reviewDecision, draft: .isDraft,
       checks: [.statusCheckRollup[] | "\(.name // .context): \(.conclusion // .state // .status)"]}'
```

GitHub computes `mergeStateStatus` in the background, so right after a push it
is often `UNKNOWN`. Before deciding, wait until it is something else, for about
half a minute at most.

| What it shows | Then |
|---|---|
| `CLEAN` or `HAS_HOOKS` | Merge (step 4) |
| `BEHIND` | Catch up with `git-workflow:sync`, push, read again |
| `BLOCKED`, checks still `PENDING` / `QUEUED` / `IN_PROGRESS`, no review needed | Arm auto-merge (step 4) |
| `UNSTABLE`, checks still `PENDING` / `QUEUED` / `IN_PROGRESS` | Wait for every check (`gh pr checks <n> --watch`), then read again. Don't arm auto-merge: `gh` treats `UNSTABLE` as ready and merges at once |
| `BLOCKED` with `review` `REVIEW_REQUIRED` or `CHANGES_REQUESTED` | Stop: a person has to review |
| A check `FAILURE`, `ERROR`, `TIMED_OUT`, `CANCELLED` or `ACTION_REQUIRED` (except when the state is `UNSTABLE`: wait as above, then ask as below) | Stop: name the failing checks |
| `DIRTY` (`mergeable` is `CONFLICTING`) | Stop: conflicts with `<base>`; offer `git-workflow:sync` |
| `DRAFT` or `draft` is `true` | Stop: the author marked it not ready |
| `BLOCKED` for any other reason | Stop: a ruleset or protection rule this skill cannot see |

`UNSTABLE` with every check finished means a non-required check failed.
GitHub allows the merge, but a red check is a signal: ask the user
(`Merge anyway` / `Leave it open`) and wait.

**Never unblock it yourself.** No `gh pr merge --admin`, `gh pr ready`,
dismissing reviews, approving your own PR, editing branch protection or
rulesets, `--no-verify` or skipped checks. Each of those turns "nothing blocks
it" into "I removed what blocked it". A stop is a finished run, not a failure:
report it (step 5) and leave the PR open.

## 4. Merge and delete the branch

The number of worktrees decides how the branch is deleted, so count them first:

```bash
git worktree list
```

`gh pr merge --delete-branch` also deletes the local branch, checking out
`<base>` here to do so. When this checkout is one of several worktrees
(Conductor, `git worktree add`), `<base>` is usually checked out in another,
so the switch fails, and would pull the workspace out from under the app that
made it. So:

| Situation | Command |
|---|---|
| Ready, one worktree | `gh pr merge <n> --<method> --delete-branch` |
| Ready, several worktrees | `gh pr merge <n> --<method>`, then `git push origin --delete <branch>` unless `deleteOnMerge` is `true` |
| `BLOCKED`, checks pending, `auto` is `true` | `gh pr merge <n> --<method> --auto` |
| `BLOCKED`, checks pending, `auto` is not `true` | Wait for the required checks to finish (`gh pr checks <n> --watch --required`), then back to step 3 |

A base with a merge queue needs no method: `gh pr merge <n>` adds the PR to
the queue, or arms auto-merge until the checks pass. Treat it like `--auto`.

With several worktrees, leave the local branch and the worktree; the app that
created the worktree removes both when the user archives it. A worktree an
agent created in `.context/worktrees/<branch-slug>` has no app to remove it:
once its `git status` is clean, run `git worktree remove <path>` from the main
checkout and delete the local branch.

Auto-merge fires after this session may have ended, so it cleans up nothing
local. The remote branch goes with the merge only when `deleteOnMerge` is
`true`; otherwise tell the user it stays until they delete it
(`git push origin --delete <branch>`). Offer to watch the auto-merge when
something can outlast this session; otherwise the report says to check later.

## 5. Report

One short message:

- The PR URL and state: merged (with the merge commit), auto-merge armed, or
  stopped.
- When stopped: the exact step 3 blocker (which review, checks or conflict)
  and what would clear it. Who clears it is up to the user.
- What was cleaned up and what was kept, with why: remote branch, local
  branch, worktree.

## Done when

```bash
gh pr view <n> --json state,mergedAt,mergeCommit,autoMergeRequest \
  -q '{state, mergedAt, commit: .mergeCommit.oid, auto: (.autoMergeRequest != null)}'
git ls-remote --heads origin <branch>
```

- `state` is `MERGED`, or `auto` is `true`, or the run stopped at a step 3
  blocker and the user knows which one.
- After a merge, `git ls-remote` prints nothing, or the user knows why the
  remote branch remains.
- After a merge with one worktree, the checkout is on `<base>`, up to date, and
  the merged branch is gone from `git branch`. With several, the checkout is
  untouched.
- No `--admin`, `gh pr ready`, review dismissal or protection change happened.
