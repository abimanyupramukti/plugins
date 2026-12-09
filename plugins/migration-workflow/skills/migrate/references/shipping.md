# Shipping a migration PR

A slice ships as one PR in a **stack**. Each slice's branch is cut from the previous slice's branch, and each PR's base is that previous branch. These are the migration rules on top of `git-workflow:commit` and `git-workflow:open-pr`. Follow those for the message format and the PR mechanics.

Project specifics come from the **plan file**: branch prefix, PR template sections, mandatory labels, and PR deny patterns. You read it at session start, so derive the script flags from it instead of re-fetching.

Commit only after the user says "commit" for this slice. Picking `Commit and ship this slice` at the step 10 stop counts as "commit" for this slice only. A plan or an earlier "go ahead" is not a commit instruction. The one exception is `migration-workflow:automate`, which commits, pushes and opens the PR itself and logs that it did.

**No review, no commit.** Before the first commit or the PR, for a slice and for item steps 4 and 6 alike, the Review step (`migration-workflow:migrate` step 8) must have run on the final diff, and its results go in the PR body's Evidence section. If it hasn't run, or the diff changed since, run it first. Automate is bound by this too.

## Branch
1. `git fetch`, then confirm the parent slice's branch on origin is the tip you expect. Concurrent sessions rebase stacks, and a branch cut from a stale parent drags the parent's old commits into its PR.
2. Name the branch `<plan prefix>/<slug>` **before the first push**. Renaming a pushed branch closes its open PR, which then needs a replacement.
3. `git switch --no-track -c <branch> origin/<parent>`. Without `--no-track`, a plain push can land on the parent's PR.
4. Run `stack-preflight` (§Scripts) before every push.

## Commits
- **Order:** Tier A first, then Tier B, then any mechanical follow-up. One commit each, split with `git apply --cached <patch>` when one file holds hunks for several commits.
- **Stage explicit paths only.** Check `git diff --cached --stat` against the intended file list; other sessions may be editing the same worktree.
- **Message:** `type(scope): lowercase imperative`, with a short body explaining why. The idioms that read well in a series:
  - adding to the module: "add the <X> <tokens> to the <module>"
  - Tier A: "move the <scope> <tokens> onto the <module>", as a refactor
  - Tier B: "move the remaining <scope> <tokens> onto the <module>", as a fix (the visible change is the correction)
  - cleanup: "remove the …"
- **No Claude mention and no co-author trailer** in messages. No tracker ids or tracker links either.

## PR
- **Title:** `<commit subject> (#<n>)`, where `n` is the PR's position in this item's stack, restarting at 1 for each item.
- **Base:** the previous slice's branch, or the base branch for an item step-4 or step-6 PR, which isn't stacked. **Assignee:** `@me`.
- **Labels:** choose from the repo's existing set by looking at recent merged PRs of the same kind, then add the plan's mandatory labels. Never add review-gate labels such as approval or QA labels; those belong to reviewers.
- **Body:** the repo's PR template, every section filled.
  - **Tier line:** "Tier A", "Tier B" or "Tier A + Tier B (separate commits)".
  - **Change table:** for Tier B, with evidence images (`evidence-kit.md` §Attaching to the PR).
  - **Evidence:** test counts and the verify result, with times, and the `Review:` line from `migration-workflow:migrate` step 8. `pr-lint` fails without it.
  - **Notes:** what was left alone and why (pre-existing bugs, deferred rows, failures that were already on the base branch).
  - **Counts:** every number comes from a script run against the diff (`git diff <base> --stat`, `grep -c`), never written from memory.
  - **QA scenarios:** name components found by grepping callers.
  - **Related PR:** only the **earlier** PRs of this stack, as `- #<n> (<short scope>)`, or `- None` for the first. A PR never names later PRs, merge order, "replaces", "stacked on", or the branch's history. Every such line goes stale at the next rebase. Work a later PR will do appears as "left for a follow-up".
  - **Closes:** `- None` unless a real shared issue closes.
- **Shared places stay self-contained:** no personal tracker ids or links, no local paths, no milestone names the team can't see. Describe the plan in plain words: "the Profile slice of the palette migration". Name a slice by its scope, not by a step number, which readers confuse with the six item steps.
- **Before `gh pr create` or `gh pr edit`**, check the title and body with `pr-lint` (§Scripts). In Claude Code the plugin's hook does this for `gh pr create` on a migration branch and blocks the call when it fails (§The PR hook); run it by hand for `gh pr edit`, and in agents without hooks. After creating the PR, run it again with `--pr <n>` (that adds the later-PR, assignee, label and base checks), then check out its branch so the workspace shows it.

## Restacking
- Rebase bottom-up and push with `--force-with-lease`, one branch at a time.
- **CI formatter bots** push commits onto stack branches, and `--force-with-lease` then refuses. Fetch, fold the bot commit into the right commit (or rebase onto it), and push again. Never force without the lease.
- **Never rename a branch that has an open PR.**
- When a parent is rewritten, every child needs rebasing. Report the new tips.

## Scripts
Both live in the migrate skill's `scripts/` folder (`<migrate skill directory>/scripts/`, next to this file's `references/`); run them from inside the repo, since they read its git state.
```bash
"<migrate skill directory>/scripts/pr-lint.py" --title "$TITLE" --body-file body.md --base <parent> --stack-pos 7 \
  --deny 'ABC-\d+' --deny 'tracker\.example/' --prefix design-system/ [--pr 123]
"<migrate skill directory>/scripts/stack-preflight.sh" --parent <parent-branch> [--expect <sha>] [--paths-file intended.txt]
```

- **`pr-lint`** rejects:
  - the plan's deny patterns, local paths, scratch-folder paths, "Claude", and `Refs:` trailers
  - any `#n` higher than the stack position, and stack-state phrases
  - a title without `(#n)`
  - a PR body with no Evidence section, or an Evidence section without a `Review:` line (skipped without `--title`, so commit messages still lint)

  With `--pr`, it also checks the live PR's assignee, labels and base.
- **`stack-preflight`** checks:
  - that the parent exists on origin at the expected tip
  - that the branch doesn't track the parent
  - when the branch name differs from its PR's head, that no rename happens while the PR is open
  - that the staged files match the intended list

## The PR hook
In Claude Code, a PreToolUse hook (`hooks/before-pr-create.mts`) runs `pr-lint` before every `gh pr create` in a repo with a migration plan file:
- It reads the plan file from the repo (`docs/` or `.context/`, a file whose first line is `# Migration plan: <name>`) or its copy at `.context/migration-plan.md`, and takes the **Branch prefix** and **PR deny patterns** lines (`../../plan/references/plan-file-template.md`).
- It runs only on a branch that starts with the prefix, and only when the plan lists deny patterns, so other PRs in the repo are untouched.
- It lints the command's `--title` and `--body` or `--body-file` with those patterns and blocks the call with `pr-lint`'s message when it fails. Fix the title or body and run the command again.
- It stays out of the way when it can't read the command, for example a body built by `$(…)` or `--fill`: then run `pr-lint` by hand.
