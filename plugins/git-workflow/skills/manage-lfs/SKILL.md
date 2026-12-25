---
name: manage-lfs
description: >-
  Sets up, repairs and removes Git LFS in a repo, and proves the files are
  stored as pointers and reach a fresh clone. Use when large or binary files
  should go to LFS, a push is rejected for file size, checked-out files are
  small pointer texts instead of images, LFS objects are missing in a clone or
  CI, or files should leave LFS. For splitting and writing the commits
  themselves, use git-workflow:commit.
---

# Manage Git LFS

Git LFS commits a small pointer file and keeps the content on an LFS server.
A filter makes the pointer at `git add`, and a `pre-push` hook uploads the
content. **When either is missing, git still reports success**: the commit
holds the whole file, or the push leaves the content behind. So check what was
stored, never only the exit code.

## 1. Diagnose before changing anything

```bash
git lfs version
git config --show-origin --get-regexp '^filter\.lfs\.|^core\.hookspath'
git grep -n 'filter=lfs' -- '.gitattributes' '**/.gitattributes'
grep -l 'git lfs pre-push' "$(git rev-parse --git-path hooks)/pre-push"
git lfs fsck --pointers
git ls-tree -r -l HEAD | sort -k4 -rn | head -20
git status --short
```

When the hooks path is `.husky/_`, that folder is generated: check and edit
`.husky/pre-push` instead.

| What it shows | Problem | Go to |
|---|---|---|
| `git lfs version` fails | git-lfs is not installed; ask before installing it | §3 |
| No `filter.lfs.clean` | New files are committed whole, and clones get pointer texts | §3 |
| `unexpectedGitObject` | A matching file is stored whole | §3 |
| No `git lfs pre-push` in the hook | Pushes leave the content behind | §3 |
| Working files of about 130 bytes starting `version https://git-lfs` | The content was never downloaded | §3 |
| A push rejected for size | The large file is in an unpushed commit | §4 |
| No `filter=lfs` line | The repo does not use LFS yet | §2 |

## 2. Decide what belongs in LFS

- **Generated files** (builds, archives, caches): `.gitignore`, not LFS.
- **Large binaries that belong to the source** (design files, video, models):
  LFS. Every version of a binary adds nearly its full size to each clone.
- **Text and small, rarely changed images**: plain git, which diffs and merges
  text. LFS adds a setup step for every clone and uses the owner's storage and
  bandwidth quota.

GitHub rejects a file over 100 MiB in plain git. LFS has its own per-file limit
and quota by plan, so for very large files read the current numbers in GitHub's
docs. Name the patterns you chose and why before tracking them.

## 3. Set up or repair

```bash
git lfs install --local
git lfs track '*.psd'
git add .gitattributes
git add --renormalize .
git diff --cached --stat
```

- `--local` limits the config to this repo, but the hooks go wherever
  `core.hooksPath` points. If §1 shows a folder outside the repo, every repo
  using it changes: ask first, and wait. If it is a tracked folder, commit the
  new hook files or remove them.
- Plain `git lfs install` changes the user's global git config, which is what
  makes future clones work: offer it, and wait for a yes.
- Skip `track` when the pattern is already in `.gitattributes`. Quote the
  pattern, or the shell expands it to today's files.
- `track` affects only later adds. `--renormalize` is what turns files already
  committed whole into pointers. It stages every tracked file with changes, so
  commit other work first, and unstage anything unrelated.

Where the fix goes depends on the commit that holds the whole file, because a
push carries every commit, not only the last one:

| That commit is | Then |
|---|---|
| The latest one, not pushed | `git commit --amend --no-edit` |
| An older one, not pushed | Unstage the renormalized files and use §4 |
| Pushed | A new commit. The old one keeps the whole file, which is fine unless the repo has to shrink (§4) |

**The repo has its own `pre-push` hook** (`Hook already exists`, common with a
hook manager): never use `--force`, which overwrites it. Make
`git lfs pre-push "$@" || exit $?` the hook's first command. Git passes the
pushed refs on stdin, so after a command that reads stdin LFS uploads nothing,
and without the exit a failed upload is ignored. If a later command needs stdin
too, save it and feed it to both. The filter is set up even when the hook step
fails.

**Content missing on the server** (`remote missing object`): from a checkout
that has it, run `git lfs push --all origin`.

**Pointer texts in the working tree**: after `git lfs install --local`, run
`git lfs pull`.

## 4. Convert commits that already exist

Needed when a commit you have not pushed holds a file over the limit: deleting
the file in a later commit does not help, because the push still carries the
old one.

First run `git lfs install --local` and settle the `pre-push` hook (§3): the
import sets up neither, so later edits would be committed whole again and the
push could leave the content behind.

Start from a clean `git status`. On a dirty tree the command asks before
discarding uncommitted changes, and `--yes` discards them.

```bash
git branch backup/before-lfs
git lfs migrate import --include='*.psd'
git lfs pull
```

By default this rewrites only the current branch's commits that are on no
remote, so nobody else is affected. It also writes `.gitattributes`.

**Rewriting pushed commits** (`--everything` or `--include-ref`) changes the
history of everyone with a clone. Offer it only when the repo has to shrink.
Say which branches change and that everyone must re-clone, ask, and wait for an
explicit yes. `git-workflow:sync` (or `../sync/SKILL.md`) explains who is
stranded by a rewrite. Without that yes, use §3.

## 5. CI and archives

- `actions/checkout` downloads pointers only, unless the step sets
  `lfs: true`. Each download uses the repo owner's bandwidth, so set it only in
  jobs that read those files.
- GitHub's source archives hold pointers unless the repo setting for LFS
  objects in archives is on.

## 6. Take files out of LFS

Download first. Untracking while the working files are pointer texts leaves
those texts committed as the real content.

```bash
git lfs pull
git lfs untrack '*.png'
git add .gitattributes
git add --renormalize .
```

Check that no file is over 100 MiB before pushing. Old commits still need their
LFS objects, and GitHub keeps counting them against the quota: freeing that
storage takes deleting and recreating the repo, or GitHub support. Tell the
user, and never delete a repo yourself.

## Done when

Commit with `git-workflow:commit`; push only when the user asked for it.

- `git lfs fsck --pointers` reports OK.
- `git lfs ls-files` lists the files that belong in LFS, and none taken out.
- After a push, a clone of the pushed branch in a temporary folder gets real
  files: `git clone --branch <branch> <url> <tmp> && git -C <tmp> lfs install --local && git -C <tmp> lfs pull`,
  then compare file sizes. Delete the clone afterwards.
- The user knows what is left: a push, the global setup, teammates who need
  `git lfs install`, or quota still in use. Name `backup/before-lfs` if you made
  it.
