# Shipping a change to the marketplace

How `plugin-maintenance:create` and `plugin-maintenance:update` land their
changes: one branch, version bumps, the checks, and a PR that is never merged
automatically.

## Apply on a branch

In the marketplace repo:

1. `git fetch origin`, then work on a clean tree branched from `origin/main`
   (`main` may be checked out in another worktree, where `git switch main`
   fails). When `git status` is not clean, add a new worktree from
   `origin/main` and work there, or stop and tell the user; never stash, since
   the changes belong to the user's other work.
2. Branch: `feat/<plugin>-<topic>` (one branch per change; one PR may touch
   several plugins).
3. Make the changes. Keep each `SKILL.md` lean: detail goes in `references/`.
   Explain the why rather than adding all-caps MUSTs.
4. Bump each touched plugin's version (patch for wording fixes, minor for new
   behaviour, a new skill or a renamed one) with
   `python3 -I <repo>/plugins/plugin-maintenance/scripts/sync_manifests.py --bump <plugin>=<patch|minor> <repo>`.
   The neutral `plugin.json` is the only file to edit by hand; the script copies
   its shared fields to `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`
   and the catalog entries, and gives the Codex version a fresh
   `+codex.<timestamp>`. After any other edit to a neutral `plugin.json`, run it
   without `--bump`.
   Update the README row when a skill's coverage changes.
5. Run `python3 -I <repo>/plugins/plugin-maintenance/skills/audit/scripts/static_check.py <repo>`
   and `python3 -I <repo>/plugins/plugin-maintenance/scripts/sync_manifests.py --check <repo>`,
   and fix any error.
6. When skill text was added or changed, have one fresh reviewer on the strong
   tier run a prompt audit on it (the `claude-api` skill's `prompt-audit` when
   available), because new rules often clash with text elsewhere. Nothing is
   committed yet, so give it the list of changed files and a saved
   `git diff origin/main` (after `git add -N` on new files), without your own
   view. Check each finding against the files, fix the ones that hold up, run
   step 5 again if you changed anything, and stop after one round. Tell the user
   which wording they approved has changed, and why.
7. Commit following the repo's convention (check with
   `git-workflow:commit`), with the version bump as its own commit in the same
   convention.

## Open the PR

Push and open the PR with `git-workflow:open-pr`: what changed per skill and
why. Don't merge unless the user explicitly asks (`git-workflow:merge`).

Tell the user the PR link and that installed copies update after the PR merges
and the marketplace is refreshed (`/plugin marketplace update` in Claude Code).
