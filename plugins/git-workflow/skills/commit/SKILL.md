---
name: commit
description: >-
  Splits work into one logical change per commit and writes each message in
  the repo's own convention (its commitlint config over its git history). Use
  when writing, amending, splitting or squashing commits, choosing a type or
  scope, deciding how many commits a mixed working tree should become, or
  fixing a message rejected by commitlint, a commit-msg hook or CI.
---

# Commit

Two decisions, in this order: where each commit ends (before staging), then
how it is described. A good message cannot repair a bundled commit, and the
repo, not habit, decides the message format.

## 1. Read the repo's rules first

```bash
cat commitlint.config.{js,cjs,mjs,ts,cts,mts} \
    .commitlintrc .commitlintrc.{json,yml,yaml,js,cjs,mjs,ts,cts,mts} 2>/dev/null
grep -A8 '"commitlint"' package.json 2>/dev/null
ls .husky/commit-msg .git/hooks/commit-msg 2>/dev/null
git log --format=%s -15
```

- **A config exists: it wins over history.** History shows what people wrote;
  the config shows what will be accepted. A type used fifty times in the log
  but missing from `type-enum` is rejected. `chore` is the usual casualty, so a
  dependency bump in such a repo is `build:`. Name the allowed types, and any
  scope or length rule, in your answer so the user can see what the message
  was checked against.
- **No config: history is the convention.** Match the log exactly, including
  whether it uses types at all. A log of `Improve reference loading` does not
  want `docs: improve reference loading`.

## 2. One logical change per commit

A bundled commit reports only one of its changes, so the rest never reach the
changelog or move the version. Split before staging when any of these holds:

- the description needs "and", a joining comma or a list;
- more than one type would fit (`feat` and `fix`, `fix` and `refactor`);
- reverting it would also revert something you want to keep;
- a formatting, lint or rename sweep rides along with a behaviour change: the
  sweep is its own commit.

A preparatory refactor is its own commit, placed before the feature or fix
that needed it. Each commit builds and passes its tests on its own.

## 3. Stage only that change

```bash
git status
git add path/to/file
git diff --staged
```

To stage part of a file, apply a patch of just those hunks to the index:
`references/partial-staging.md` §Stage part of a file. `git add -p` waits for
keyboard input, which an agent's shell cannot give. Use `git add -A`,
`git add .` or `git commit -a` only when `git status` shows the whole tree is
one change.

## 4. Write the message

- **Type**: from what the change does for the user of the code, not from the
  files touched, and from the set §1 found.
- **Description**: the repo's style. Without one: imperative, lowercase start,
  no trailing period, at most 72 characters.
- **Body**: why, and any non-obvious consequence; the diff shows what. Everyone
  who clones the repo reads it, so reference only what they can open. A
  personal tracker id or a local path (`.context/`, `/tmp/`) goes in as plain
  words.
- **Breaking change**, in a repo that uses Conventional Commits: `!` before the
  colon, a `BREAKING CHANGE: <what broke>` footer, or both. A removed or
  renamed public API is never `chore:`: `refactor!` for a structural change,
  `feat!` for a deliberate product decision, `fix!` for a fix that changes a
  contract.

## 5. Verify, and fix a rejection

When the repo has commitlint, check the message before committing; it is
cheaper than a rejected hook or pipeline:

```bash
printf '%s\n' "build: bump express to 4.19.2" | npx --no-install commitlint
```

When a hook or CI rejects a message, read which rule failed, fix it by §1 and
commit again. Never skip the hook with `--no-verify`. In Claude Code, this
plugin's hook lints each new commit when commitlint is installed and reports a
failure; amend the message before pushing.

## 6. After the last commit: offer the PR

Once every logical change of the work is committed, ask once whether to open
a pull request: with the question tool when the agent has one (AskUserQuestion
in Claude Code: `Open a PR`, or `Push to update PR #<n>` when one is open, and
`Not now`); otherwise ask the table's question in one message, and wait. A yes goes to
`git-workflow:open-pr` (or `../open-pr/SKILL.md`); push nothing before the
answer.

```bash
git branch --show-current
gh repo view --json defaultBranchRef -q .defaultBranchRef.name
git rev-list --count origin/<default>..HEAD
gh pr view --json number,state -q '"\(.number) \(.state)"' 2>/dev/null
```

| State | Then |
|---|---|
| Not the default branch, ahead of it, no `OPEN` PR | Ask: "Open a PR for `<branch>`?" |
| The branch already has an `OPEN` PR | Ask instead: "Push to update PR #`<n>`?" |
| On the default branch, no `origin` remote, or no `gh` | Stay quiet: the commit was the whole job |
| Committing for `git-workflow:open-pr` or `git-workflow:merge` | Stay quiet: that skill is already shipping it |

After pushing to an open PR, rewrite its title or body with `git-workflow:open-pr` if they no longer match the commits: reviewers read the description, not the log.
