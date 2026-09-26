---
name: branch-sync
description: >-
  Use when a branch has fallen behind the branch it will merge into — behind by
  N commits, "out-of-date with the base branch", a stale PR, or before opening
  one — including choosing between rebase and merge to catch up, and whether
  catching up is safe on a branch other people already have.
---

# Syncing With the Target Branch

**Never rewrite a branch someone else has.** Rebasing a shared branch replaces
every commit with a new one. Anyone holding the old commits — a reviewer, a
teammate mid-edit — is stranded, and git will not warn you.

## Check who else is on the branch, before you decide

`<target>` is the branch this one merges into — the PR's base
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
| **Another author's commits, or a PR under review** | `git merge origin/<branch>` if it has commits you lack, then `git merge origin/<target>`, then a plain `git push` | A rewrite strands checkouts you cannot see; taking their pushed work first means the push needs no force |
| Base was squash-merged or itself rebased | `git rebase --onto origin/<target> <old-base> HEAD` | A plain rebase replays commits that already landed |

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

## Rationalizations

| Excuse | Reality |
|---|---|
| "I used `--force-with-lease`, so it's safe" | Lease guards the remote, not their laptop. See above — it succeeds and still strands them. |
| "Rebase is how you sync a branch" | Rebase is how you sync a branch **you alone hold**. The author check takes two seconds. |
| "We're demoing in 20 minutes" | Deadline pressure is why the branch is shared. A merge commit costs nothing now; recovering their work costs their afternoon. |
| "Their commits are still in my rebased history" | Rewritten, with new SHAs. Their local branch now points at commits that are unreachable on the remote. |
| "I'll tell them to just re-pull" | What they re-pull no longer contains their unpushed work. |
| "The merge commit is ugly" | Squash-merge at the PR collapses it anyway. Ugly history beats lost work. |

## Red flags — stop and run the author check

- About to `push --force` (or `--force-with-lease`) on a branch you did not create alone
- Rebasing a branch that already exists on the remote
- Thinking "it's my branch" without having run the author check after a fresh `git fetch`
- A PR on this branch already has review comments

## If you have already rewritten it

Do not push again. `git reflog` still holds your pre-rebase tip:

```bash
git reflog                       # find the commit before the rebase
git reset --hard <that-sha>
```

If you already pushed, tell the affected person before they pull — their
recovery is also `git reflog`, and it is far easier while they still remember.
