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

## 1. Read the config before the log

```bash
cat commitlint.config.{js,cjs,mjs,ts,cts,mts} \
    .commitlintrc .commitlintrc.{json,yml,yaml,js,cjs,mjs,ts,cts,mts} 2>/dev/null
grep -A8 '"commitlint"' package.json 2>/dev/null
ls .husky/commit-msg .git/hooks/commit-msg 2>/dev/null
```

Name the allowed types (`type-enum`) and any scope or length rules in your
answer, so the user can see what the message was checked against.

## 2. The config wins over history

History shows what people wrote; the config shows what will be accepted. A
type that appears fifty times in `git log` but is missing from `type-enum` is
rejected. `chore` is the usual casualty: many configs drop it while the log is
full of old `chore:` commits that predate the config or landed without a hook.
A dependency bump in such a repo is `build:`.

## 3. No config: history is the convention

Match the log exactly, including whether it uses types at all. A repo whose
log reads `Improve reference loading` does not want
`docs: improve reference loading`.

## 4. Verify before you commit

```bash
echo "build: bump express to 4.19.2" | npx commitlint
```

Cheaper than a rejected pipeline. Run it whenever the type you picked is one
you have not seen pass in this repo before.
