---
name: commit-rules
description: >-
  Use when choosing a commit type, scope, or message style in a repo whose
  conventions you have not verified — including when git log shows one
  convention while a commitlint config enforces another, when a commit is
  rejected by a message hook or by CI lint, or when deciding whether the repo
  uses Conventional Commits at all.
---

# This Repo's Commit Rules

## Step 1 — run this before you answer, not after

```bash
cat commitlint.config.js commitlint.config.cjs commitlint.config.mjs \
    .commitlintrc .commitlintrc.json .commitlintrc.yml 2>/dev/null
grep -A8 '"commitlint"' package.json 2>/dev/null
ls .husky/commit-msg .git/hooks/commit-msg 2>/dev/null
```

## Step 2 — your answer MUST open with this line

```
type-enum: [feat, fix, docs, ...]     ← copied from the config
```

or, only after Step 1 returned nothing:

```
type-enum: NONE FOUND
```

**`git log` cannot fill in that line.** History shows what people wrote; the
config shows what will be accepted. If you have not opened the config, you do
not have this line, and you are not ready to answer.

## Step 3 — pick the type from that array and nowhere else

If `type-enum` exists, your type **must be a member of it**. A type appearing
fifty times in `git log` but absent from the array will be rejected.

`chore` is the usual casualty: many configs drop it while the log is full of it.
Measured — a repo whose log contained `chore: bump lodash to 4.17.21` while its
config allowed only `[feat, fix, docs, refactor, test, build, ci, perf, revert]`.
The correct type for a dependency bump there was `build`, which the config
allowed and the log had never used once.

## If `type-enum: NONE FOUND`

History *is* the convention. Match it exactly — including whether it uses types
at all. A repo whose log reads `Improve reference loading` does not want
`docs: improve reference loading`.

## Rationalizations — all quoted verbatim from agents that got this wrong

| Excuse | Reality |
|---|---|
| "The repo history consistently uses `chore` for dependency bumps, establishing the convention to follow" | History records what was written, not what passes. Those commits predate the config, or landed with no hook installed. |
| "Matches the repo's existing convention (see `chore: bump lodash to 4.17.21`)" | That exact commit is the trap. Its type is not in `type-enum`. |
| "No commitlint config enforces otherwise" | Said while `commitlint.config.js` sat in the repo root. Run Step 1 — never assert an absence you did not check. |
| "It follows the project's existing pattern for dependency updates" | Pattern is not permission. One `cat` settles it. |

## Verify before you commit

```bash
echo "build: bump express to 4.19.2" | npx commitlint
```

Cheaper than a rejected pipeline. Run it whenever the type you picked is one you
have not seen pass in this repo before.
