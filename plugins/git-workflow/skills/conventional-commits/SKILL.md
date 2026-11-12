---
name: conventional-commits
description: >-
  Use when writing, amending, or reviewing a git commit message, when staging
  changes and deciding how many commits the work should become, when squashing
  or rebasing, or when a repo derives a CHANGELOG or SemVer bump from its
  history — including when a commit is rejected by commitlint or a message
  hook, when the user asks "what should the commit message be?", or when the
  working tree mixes unrelated changes.
---

# Conventional Commits

Applies the [Conventional Commits v1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) specification, plus one working rule this skill enforces on top of the spec: **every commit is atomic**.

Committing is two separate decisions, in this order:

1. **Where does this commit end?** — atomicity. Decided *before* staging.
2. **How is it described?** — the message format.

Decision 2 cannot repair a failure of decision 1. A commit carries exactly one type, so a bundled commit reports only one of its changes: the rest never reach the CHANGELOG and never move the version. Splitting after the fact means rewriting history; splitting before staging costs seconds.

---

## 1. Atomicity

**One commit = one logical change.** A change is one logical change when it can be described by a single type and a single description without joining clauses.

**Never bundle unrelated changes into one commit.** This holds regardless of how small the extra change is, how late in the session it is, or whether the user asked for speed.

### The split test

Apply before staging. **Any** yes means split:

| Question | If yes |
|---|---|
| Does the description need "and", a joining comma, or a bullet list? | Split |
| Would more than one type (`feat` + `fix`, `fix` + `refactor`) apply? | Split |
| Does it touch unrelated scopes with no dependency between them? | Split — one commit per scope |
| Would reverting it also revert something you would want to keep? | Split |
| Is a formatting/lint/rename sweep riding along with a behavior change? | Split — mechanical changes commit separately from behavioral ones |

Each resulting commit must stand on its own: it builds and its tests pass at that commit, not only after the last one in the series.

**Preparatory refactor is its own commit, first.** When a feature or fix required restructuring to make room for it, that is two commits in order: `refactor:` (no behavior change, tests still pass), then `feat:`/`fix:`. This is the common case, not an exception — do not merge them because they were written together.

### Staging discipline

Atomicity is enforced at staging, not at commit time.

```bash
git status                 # see the WHOLE working tree first, not just what you touched
git add path/to/file
git diff --staged          # confirm only the one logical change is staged
git commit
```

To stage part of a file, write the hunks you want as a patch and apply it to
the index with `git apply --cached <patch>`: `git add -p` waits for keyboard
input, which an agent's shell cannot give.

Do not use `git add -A`, `git add .`, or `git commit -a` unless `git status` has already shown that the entire tree is one logical change.

### Rationalizations

| Excuse | Reality |
|---|---|
| "It's all part of the same feature" | The feature and the unrelated lint fix you noticed are two commits. Shared session ≠ shared change. |
| "These changes are tiny" | Size is not the unit. One logical change is the unit. |
| "Splitting takes too long" | Staging one hunk costs seconds. Bisecting an unsplittable history costs hours. |
| "The tests only pass with both changes" | Then verify that — run them. If it is true, they are genuinely one change. If you assumed it, split. |
| "I'll clean it up when I squash" | The merged history is what changelog and version tooling read. Squashing removes boundaries; it does not create them. |
| "The user is in a hurry" | Speed is the reason to stage precisely, not the reason to skip it. |

### Red flags — stop and re-split

- The description you are drafting contains "and", "also", or a list
- You ran `git add -A` without reading `git status` first
- Two types would fit the commit
- You are writing a body to explain unrelated changes
- You catch yourself thinking "close enough, it's one PR anyway"

---

## 2. Message format

Follow [Conventional Commits v1.0.0](https://www.conventionalcommits.org/en/v1.0.0/):
`<type>[(scope)][!]: <description>`, then an optional body and footers, each
after one blank line. Only what the spec leaves open, or what is easy to get
wrong, is written here.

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
2. Apply the split test — one logical change per commit
3. Stage that change only (`git add <path>` / `git apply --cached`), confirm with `git diff --staged`
4. Type from effect, not from files touched — and from the repo's allowed set (`git-workflow:commit-rules`)
5. `!` or `BREAKING CHANGE:` footer if a public contract changes (§3)
6. Repeat from 1 for the next logical change
7. Series finished → ask once whether to open (or update) the PR (§4)
