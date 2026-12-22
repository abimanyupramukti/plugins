---
name: sync
description: >-
  Catches a branch up with the branch it will merge into without rewriting
  history others hold, choosing rebase or merge from the branch's state: never
  pushed, pushed by you alone, or shared with others. Use when a branch or PR
  is behind or "out-of-date with the base branch", before opening a PR on a
  stale branch, or to recover from a rebase or force-push that rewrote work
  others hold.
---

# Syncing With the Target Branch

**Never rewrite a branch someone else has.** Rebasing a shared branch replaces
every commit with a new one. Anyone holding the old commits — a reviewer, a
teammate mid-edit — is stranded, and git will not warn you.

## Check who else is on the branch, before you decide

`<target>` is the base branch: the PR's base
(`gh pr view --json baseRefName -q .baseRefName`), else the repo default
(`git symbolic-ref --short refs/remotes/origin/HEAD | sed 's@^origin/@@'`; if that
fails — git older than 2.48, or a remote never fetched — ask the remote:
`git remote show origin | sed -n 's/.*HEAD branch: //p'`). It is not always `main`.

```bash
git fetch origin
git log --format='%an' HEAD origin/<branch> --not origin/<target> | sort -u
```

Drop `origin/<branch>` only if it does not exist (never pushed). Keep it
otherwise: `HEAD` alone misses a teammate's commits that are on the remote but
not yet in your checkout — exactly the ones a force-push deletes.

**More than one name means the branch is shared.** Other signals: an open PR
with review comments, or anyone who has told you they pulled it.

## Then pick from the branch's state, not from preference

| Branch state | Catch up with | Why |
|---|---|---|
| Never pushed | `git rebase origin/<target>` | Nobody can be holding it |
| Pushed, you are the only author, no PR reviews | `git rebase origin/<target>` then `git push --force-with-lease` | Only your own remote state is at risk |
| **Another author's commits, or a PR under review** | `git merge origin/<branch>` if it has commits you lack, then `git merge origin/<target>`, then a plain `git push` | A rewrite strands checkouts you cannot see; taking their pushed work first means the push needs no force. A squash-merge at the PR collapses the merge commits anyway |
| Base was squash-merged or itself rebased | `git rebase --onto origin/<target> <old-base>` with the branch checked out | A plain rebase replays commits that already landed |

## `--force-with-lease` does not make this safe

The lease compares the remote against what you last fetched. **It cannot see a
teammate's local clone.** If they have not pushed, your lease is valid and the
push succeeds — stranding them anyway.

Measured: a leased force-push on a branch carrying a second author's commits
succeeded, and moved the teammate's orphaned-commit count from 1 to 4. The lease
did nothing. It is protection against a stale remote, not against a colleague.

It does not protect their *pushed* commits either, once you have fetched them.
Measured: `git fetch`, rebase, `push --force-with-lease` — the lease matched the
freshly fetched ref, the push succeeded, and the teammate's pushed commit was
gone from the remote. The author check above, reading `origin/<branch>`, is what
catches this.

## If you have already rewritten it

Do not push again. `git reflog` still holds your pre-rebase tip. The reset
discards uncommitted changes for good, so commit or stash them first:

```bash
git reflog                       # find the commit before the rebase
git reset --hard <that-sha>
```

If you already pushed, tell the affected person before they pull — their
recovery is also `git reflog`, and it is far easier while they still remember.
