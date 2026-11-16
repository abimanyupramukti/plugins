---
name: conventional-commits
description: >-
  Use when writing, amending, or reviewing a git commit message, when staging
  changes and deciding how many commits the work should become, when squashing
  or rebasing, or when a repo derives a CHANGELOG or SemVer bump from its
  history — including when the user asks "what should the commit message
  be?", or when the working tree mixes unrelated changes. A message rejected
  by commitlint or a hook goes to git-workflow:commit-rules.
---

# Conventional Commits

Committing is two decisions, in this order: where the commit ends
(atomicity, decided before staging), then how it is described (the message).
A good message cannot repair a bundled commit.

---

## 1. Atomicity

**One commit = one logical change**: one type and one description without a
joining "and". A bundled commit reports only one of its changes, so the rest
never reach the CHANGELOG or move the version. Split before staging; it costs
seconds, and splitting afterwards means rewriting history.

Split when any of these holds:

- the description needs "and", a joining comma, or a list;
- more than one type would fit (`feat` + `fix`, `fix` + `refactor`);
- reverting it would also revert something you want to keep;
- a formatting, lint or rename sweep rides along with a behaviour change: the
  sweep is its own commit.

A preparatory refactor is its own `refactor:` commit, placed before the
`feat:`/`fix:` that needed it, even when both were written together. Each
commit builds and passes its tests on its own.

### Staging

```bash
git status                 # the whole working tree, not just what you touched
git add path/to/file
git diff --staged          # only the one logical change is staged
git commit
```

To stage part of a file, write the hunks you want as a patch and apply it to
the index with `git apply --cached <patch>`: `git add -p` waits for keyboard
input, which an agent's shell cannot give. Use `git add -A`, `git add .` or
`git commit -a` only when `git status` shows the whole tree is one change.

## 2. Message format

Follow [Conventional Commits v1.0.0](https://www.conventionalcommits.org/en/v1.0.0/).
Only what the spec leaves open, or what is easy to get wrong, is written here.

- **Type.** The repo decides which types it accepts: resolve them with
  `git-workflow:commit-rules` (or read `../commit-rules/SKILL.md`) before
  picking one. Its commitlint config outranks `git log` and the usual
  Angular list. Choose the type from what the change does for the user of
  the code, not from the files you touched.
- **Description.** Default to imperative mood, lowercase start, no trailing
  period, at most 72 characters, unless the repo's commitlint config (or,
  when it has none, its history) says otherwise.
- **Body.** Explain why and any non-obvious consequence; the diff shows what.
  A commit outlives the session and everyone who clones the repo reads it, so
  reference only what they can open (the repo, its PRs and issues, team
  trackers). A personal tracker id or a local path (`.context/`, `/tmp/`)
  goes in as plain words. The same rule covers PR text:
  `git-workflow:pull-request`.

## 3. Breaking changes

Signal a broken public contract with `!` before the colon, a
`BREAKING CHANGE: <what broke>` footer (uppercase), or both. `!` works on any
type: a bug fix that changes a public contract is `fix!:`.

A removal or rename of public API is never `chore:`. Use `refactor!` for a
structural change (rename, move, changed signature) and `feat!` for a
deliberate product decision (dropping a platform or a documented capability).

---

## 4. After the last commit: offer the PR

Once the series is finished — every logical change of the work committed,
typically as the session wraps up — ask in one line whether to open a pull
request too. A yes goes to `git-workflow:pull-request` (or
`../pull-request/SKILL.md`); a no ends it. Ask once per series, and push
nothing before the answer.

Ask only when a PR is the natural next step:

```bash
git branch --show-current
gh repo view --json defaultBranchRef -q .defaultBranchRef.name
git rev-list --count origin/<default>..HEAD
gh pr view --json number,state -q '"\(.number) \(.state)"' 2>/dev/null
```

| State | Then |
|---|---|
| Branch is not the default branch, is ahead of it, and has no `OPEN` PR | Ask: "Open a PR for `<branch>`?" |
| Branch already has an `OPEN` PR | Ask instead: "Push to update PR #`<n>`?" |
| On the default branch, no `origin` remote, or `gh` unavailable | Stay quiet: the commit was the whole job |
| You are committing for `git-workflow:pull-request` | Stay quiet: that skill is already opening the PR |

---

## Quick reference

1. `git status` — read the whole tree
2. Split — one logical change per commit (§1)
3. Stage that change only (`git add <path>` / `git apply --cached`), confirm with `git diff --staged`
4. Type from effect, not from files touched — and from the repo's allowed set (`git-workflow:commit-rules`)
5. `!` or `BREAKING CHANGE:` footer if a public contract changes (§3)
6. Repeat from 1 for the next logical change
7. Series finished → ask once whether to open (or update) the PR (§4)
