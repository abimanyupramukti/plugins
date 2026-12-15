---
name: open-pr
description: >-
  Opens or edits a pull request against the right base, with a title in the
  repo's commit style, a self-contained description filled into the repo's PR
  template, the author assigned and labels set. Use for "create a PR", gh pr
  create or gh pr edit, writing or rewriting a PR title or description
  (including when another skill supplies a body format), adding screenshots or
  before/after images, or fixing a PR without an assignee or labels.
---

# Opening a Pull Request

A PR is a shared, permanent record: reviewers, release tooling and future
readers see only what it says and what it links to. Every PR leaves your hands
**committed atomically**, **pushed against the right base**, **titled**,
**assigned**, **labelled**, **templated**, and **self-contained**.

## 1. Commit the work first

A PR ships commits, not a working tree. Read the tree before anything else:

```bash
git status --porcelain
git branch --show-current
```

When it lists changes that belong to this PR, commit them with
`git-workflow:commit` (or read `../commit/SKILL.md`)
and follow it in full: one atomic commit per logical change, every commit
message built the same way. A PR's history is only as consistent as the
commits it is made of, so the hand-off holds even when the user said "just
open the PR".

- On the branch this PR would merge into (`main`, `develop`), create a new
  branch first, named by the repo's branch convention, so the commits land on
  it and the base stays untouched.
- Changes that do not belong to this PR stay uncommitted: list them for the
  user and let them decide, with a multi-select question when the agent has
  one (AskUserQuestion in Claude Code), otherwise as a numbered list, and wait.
  Scratch files and unrelated edits ride along only on their say-so.
- Skip that skill's closing "open a PR?" question; you are already opening
  one.

## 2. Push against the right base

`<base>` is the branch this one merges into — resolve it the way
`git-workflow:sync` resolves `<target>` (the PR's `baseRefName`, else
the repo default). It is not always `main`, and `gh pr create` without `--base`
targets the default branch whatever the work was cut from.

A new PR has no `baseRefName` yet. When the remote has other long-lived
branches (`develop`, `release/*`), find the one this branch was cut from —
the fewest commits between it and `HEAD`:

```bash
git for-each-ref --format='%(refname:short)' refs/remotes/origin \
  | grep -v -e '^origin$' -e '^origin/HEAD$' -e "^origin/$(git branch --show-current)$" \
  | while read b; do echo "$(git rev-list --count "$b"..HEAD) $b"; done | sort -n | head -3
```

A tie, or a top hit that is another feature branch, means ask the user: with
the question tool when the agent has one, one option per candidate (up to 3)
with its commit count; otherwise list them numbered in one message, and wait.

If the branch is behind `<base>`, catch it up with `git-workflow:sync`
first. Then push before creating: on an unpushed branch `gh pr create` stops at
an interactive "where to push?" prompt, which an agent cannot answer.

```bash
git push -u origin HEAD
gh pr create --base <base> ...
```

## 3. Title it the way this repo writes commits

When the PR is squash-merged, its title becomes the commit subject on `<base>`,
and changelog and SemVer tooling read it there. Write it in the convention
`git-workflow:commit` §1 finds: a Conventional Commits header with a type and
scope the repo accepts when it uses them, and the log's own style when it does
not. A one-commit branch usually takes that commit's subject; a longer one
describes the branch as a whole.

## 4. Assign the author

The assignee is how a PR shows up in its author's "my PRs" views and review
dashboards; an unassigned PR drifts out of sight.

- Opening the PR for the user: `gh pr create ... --assignee @me`.
- Fixing an existing PR: assign its author, who may not be you —
  `gh pr view <n> --json author -q .author.login`, then
  `gh pr edit <n> --add-assignee <login>`. A bot author (`dependabot[bot]`)
  cannot be assigned; assign `@me`, the account doing the work.

## 5. Label from the repo's own label set

Labels drive release-note categories, filters and triage, and every repo names
them differently, so learn this repo's vocabulary before picking:

```bash
gh label list --limit 200                                   # names + descriptions
gh pr list --state merged --limit 20 --json title,labels \
  -q '.[] | "\(.title)  →  \([.labels[].name] | join(", "))"'
cat .github/release.yml 2>/dev/null                         # labels → release-note sections
```

If `gh label list` returns any labels, the PR carries at least one, every one
of them from that list. Pick on the label descriptions, on how similar merged
PRs were labelled, and on the release-note section the change belongs in. When
nothing fits well, use the closest and tell the user which label is missing;
the label set is theirs to change. Only a repo with no labels at all gets an
unlabelled PR.

```bash
gh pr create ... --label <a> --label <b>
gh pr edit <n> --add-label <a>
```

## 6. Follow the repo's PR template

The template is the team's contract for what a PR states; reviewers and bots
read its sections. GitHub matches its name in any case, so search the same way:

```bash
find . -maxdepth 3 -ipath '*pull_request_template*' \
  -not -path './.git/*' -not -path './node_modules/*'
```

When there are several (a `PULL_REQUEST_TEMPLATE/` folder), use the one whose
name fits the change. With no local file, an organisation-wide template may
still apply: take the section structure from recent merged bodies
(`gh pr list --state merged --limit 5 --json body`).

**The template outranks every other body format, including one another skill
supplies.** The body is that template, filled in:

- Every heading, in the template's order and spelling; no headings added.
- Each section filled, or `None` when it does not apply.
- Checklists, `key: value` lines and HTML comments kept; tick only what is true.
- Formatting copied from how recent merged PRs filled it.

Another skill's body format goes inside the template's main "what changed"
section, its headings turned into bold lead-ins so the template's headings stay
exactly as written. With no template at all, use that format or a short summary.

Keep the prose to about 15 lines, so a reviewer reads all of it; longer detail
goes in a `<details>` block. When later commits change what the PR does,
rewrite the body from the current diff instead of appending to it: reviewers
read it as the state of the PR, not its history.

Write the body to a file and pass `--body-file`; backticks and `$` in an inline
`--body "..."` are expanded by the shell.

**Screenshots, before/after shots, or any other image in the body:** read
`references/images.md` first. It covers uploading them with `gh ... --attach`,
and the hand-off to the user when this `gh` has no `--attach`.

## 7. Keep everything self-contained

A link the reader cannot open is a dead end, and private context in a PR is
published to everyone with repo access. The title, body and every commit
message on the branch reference only what a reviewer can open: the repo, its
PRs and issues, team trackers, and shared design files. Write the user's
private context in plain words:

| Private context | Write instead |
|---|---|
| A personal tracker id or link (`ABC-80`, a private Linear/Notion URL) | What it is: "step 2 of the palette migration" |
| A local path (`.context/`, `/tmp/`, `/Users/...`, a worktree name) | The repo path, or a description of the artefact |
| Session artefacts (a plan file, a scratch script) | Its conclusion, stated in the PR |

A tracker id alone does not say whose tracker it is. Look for its prefix in the
current context — the conversation, the branch name, merged PR titles and
bodies, `git log origin/<base>` — and keep it when the team already uses it
there. When nothing settles it, ask the user, and write it in plain words until
they answer.

Branch names follow the repo's branch convention, even when that includes a
tracker id.

A commit message that needs rewording after it was pushed is a history
rewrite: run `git-workflow:sync`'s shared-branch check before
force-pushing.

## Done when

```bash
gh pr view <n> --json baseRefName,assignees,labels,title,body \
  -q '{base: .baseRefName, assignees: [.assignees[].login], labels: [.labels[].name], title, body}'
git log --format=%B origin/<base>..HEAD
git status --porcelain
```

- `git status --porcelain` is empty, or lists only what the user chose to
  leave out of this PR.
- `base` is the branch this work merges into.
- `title` follows the repo's commit convention (a type it accepts, when it
  uses types).
- `assignees` holds the PR's author, or `@me` when the author is a bot.
- `labels` is non-empty whenever `gh label list` is, and every entry came from
  it.
- The body has every template heading, in order, each filled or `None`.
- No `<!-- IMG:` placeholder or `](./` local image reference is left, or the
  user knows which images are still waiting.
- Grep the title, body and commit messages for `[A-Z]{2,}-[0-9]+`, `http`,
  `/Users/`, `/tmp/` and `.context/`, and review every hit: keep the ones a
  reviewer can open, and rewrite the rest in plain words.
