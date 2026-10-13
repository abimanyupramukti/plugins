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
git add path/to/file       # or: git add -p   for hunk-level splitting
git diff --staged          # confirm only the one logical change is staged
git commit
```

Do not use `git add -A`, `git add .`, or `git commit -a` unless `git status` has already shown that the entire tree is one logical change.

### Rationalizations

| Excuse | Reality |
|---|---|
| "It's all part of the same feature" | The feature and the unrelated lint fix you noticed are two commits. Shared session ≠ shared change. |
| "These changes are tiny" | Size is not the unit. One logical change is the unit. |
| "Splitting takes too long" | `git add -p` costs ~30 seconds. Bisecting an unsplittable history costs hours. |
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

```
<type>[optional scope][!]: <description>

[optional body]

[optional footer(s)]
```

The type, optional scope, optional `!`, and a **required** `: ` (colon + space) form the prefix (rule 1). Body and footers are each separated by exactly one blank line (rules 6, 8).

### Type

| Type | Status | SemVer | Use for |
|---|---|---|---|
| `feat` | **Spec, rule 2** — MUST be used | MINOR | Adds a new feature to the application or library |
| `fix` | **Spec, rule 3** — MUST be used | PATCH | Fixes a bug in the application |

Rule 14 allows any other type. The set below is the widely used **Angular / `@commitlint/config-conventional` convention — not part of the specification.** The repo decides which types it accepts: resolve them with `git-workflow:commit-rules` (or read `../commit-rules/SKILL.md`) before picking one. Its commitlint config outranks both this table and `git log`.

| Type | Use for |
|---|---|
| `build` | Build system or external dependencies |
| `chore` | Maintenance with no src or test change |
| `ci` | CI configuration and scripts |
| `docs` | Documentation only |
| `perf` | Performance improvement |
| `refactor` | Restructuring that neither fixes a bug nor adds a feature |
| `revert` | Reverts a previous commit |
| `style` | Formatting only — whitespace, semicolons; no behavior change |
| `test` | Adding or correcting tests |

Choosing the type: the type describes **what the change does for the user of the code**, not what you edited. New capability → `feat`. Corrects wrong behavior → `fix`. Same behavior, different structure → `refactor`. Same behavior, faster → `perf`.

**Removals and renames of public API.** The spec does not settle which type these take — rule 2 only says that *adding* a feature MUST be `feat`. What is not optional is the `!` (§3); the type is secondary. Convention: `refactor!` for structural changes (rename, move, changed signature), `feat!` for a deliberate product decision (dropping a platform or a documented capability — the spec illustrates this shape with `feat!: drop support for Node 6`). Never `chore:` — a breaking change is not a chore.

Every type other than `feat` and `fix` implies **no version bump** — unless it carries a breaking-change signal (§3), which makes it MAJOR regardless of type.

### Scope

Optional. A noun naming a section of the codebase, in parentheses, before the colon (rule 4): `fix(parser): ...`. Use the repo's established scopes; do not invent a taxonomy for a single commit.

### Description

A short summary of the change, immediately after the colon and space (rule 5).

The spec does **not** mandate imperative mood, lowercase, absence of a trailing period, or a character limit. Those are widespread git/Angular conventions and most repos enforce them via commitlint. Default to: imperative mood ("add", not "added"/"adds"), lowercase start, no trailing period, ≤ 72 characters — unless the repo's commitlint config says otherwise, or, when it has none, its history does (see `git-workflow:commit-rules`).

### Body

Optional, free-form, any number of paragraphs, beginning one blank line after the description (rules 6, 7). Explain **why** and any non-obvious consequence — the diff already shows what changed.

A commit outlives the session that wrote it, and everyone who clones the repo reads it. Reference only what they can open — the repo, its PRs and issues, team trackers; a personal tracker id or a local path (`.context/`, `/tmp/`) goes in as plain words. The same rule covers PR text: `git-workflow:pull-request`.

### Footers

One or more, one blank line after the body (rule 8). Each is a token, then either `: ` or ` #`, then a value.

Rule 9, verbatim:

> A footer's token MUST use `-` in place of whitespace characters, e.g., `Acked-by` (this helps differentiate the footer section from a multi-paragraph body). An exception is made for `BREAKING CHANGE`, which MAY also be used as a token.

A footer value may span spaces and newlines; parsing stops at the next valid token/separator pair (rule 10).

```
Reviewed-by: Z
Refs: #123
```

### Casing

Rule 15, verbatim:

> The units of information that make up Conventional Commits MUST NOT be treated as case-sensitive by implementors, with the exception of BREAKING CHANGE which MUST be uppercase.

---

## 3. Breaking changes

A breaking change MUST be signalled in the prefix, in a footer, or both (rule 11). Either signal alone triggers a MAJOR bump.

| Signal | Form | Notes |
|---|---|---|
| Prefix | `!` immediately before the `:` — `feat(api)!: ...` | The description then describes the break; the footer MAY be omitted (rule 13) |
| Footer | `BREAKING CHANGE: <description>`, uppercase, colon + space (rule 12) | `BREAKING-CHANGE` is synonymous when used as a footer token (rule 16) |

`!` is not restricted to `feat`. A bug fix that changes a public contract is `fix!:` and bumps MAJOR — the type still describes the change; `!` describes its blast radius.

**SemVer mapping:** `fix` → PATCH · `feat` → MINOR · any type with `!` or a `BREAKING CHANGE` footer → MAJOR.

---

## 4. Examples

```
docs: correct spelling of CHANGELOG
```

```
feat(lang): add Polish language
```

```
feat!: send an email to the customer when a product is shipped
```

```
feat!: drop support for Node 6

BREAKING CHANGE: use JavaScript features not available in Node 6.
```

```
feat: allow provided config object to extend other configs

BREAKING CHANGE: `extends` key in config file is now used for extending other config files
```

```
fix: prevent racing of requests

Introduce a request id and a reference to latest request. Dismiss
incoming responses other than from latest request.

Remove timeouts which were used to mitigate the racing issue but are
obsolete now.

Reviewed-by: Z
Refs: #123
```

Reverting: use type `revert` with a footer naming the reverted SHAs.

```
revert: let us never again speak of the noodle incident

Refs: 676104e, a215868
```

---

## 5. Common mistakes

| Mistake | Fix |
|---|---|
| `feat: add filter and fix crash on empty list` | Two changes → two commits (see §1) |
| `Feat: Add filter.` — type is fine, but check the repo | Casing is not spec-enforced (rule 15), but be consistent with existing history |
| `breaking change: drop Node 6` | Must be uppercase `BREAKING CHANGE` and belongs in a footer, not the type slot |
| `feat:add filter` | The space after the colon is required (rule 1) |
| `chore: rename getUser to fetchUser` on a public API | A public rename is breaking → `refactor!: rename getUser to fetchUser`, with the break described |
| Body starts on the line right after the description | A blank line between description and body is required (rule 6) |
| `Reviewed by: Z` as a footer | Footer tokens replace whitespace with `-` → `Reviewed-by: Z` (rule 9). `BREAKING CHANGE` is the only exception |
| Inventing `feature:` / `bugfix:` | `feat` and `fix` are the spec's mandated spellings (rules 2, 3) |
| Type chosen from the files touched | Choose from the effect on the code's users |

---

## 6. After the last commit: offer the PR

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
3. Stage that change only (`git add <path>` / `git add -p`), confirm with `git diff --staged`
4. Type from effect, not from files touched — and from the repo's allowed set (`git-workflow:commit-rules`)
5. `!` or `BREAKING CHANGE:` footer if a public contract changes
6. Repeat from 1 for the next logical change
7. Series finished → ask once whether to open (or update) the PR (§6)
