---
name: install
description: >-
  Use when installing, updating, checking, or removing the workspace harness — the shared
  workspace rules block, git-ignored .context/ folder, saved plans and app integrations from
  the workspace-harness plugin — for Claude Code, Codex, Paseo, Conductor or Supacode. Covers
  "set up the harness", "add the Paseo integration", "is the harness working in this session?",
  "why don't my agents get the workspace block?", "update/uninstall the harness", and moving the
  Paseo plugin between a local path and GitHub.
---

# Install the Workspace Harness

The harness has **targets**, and each one runs where it can:

| Target | Installs | Gives you |
|---|---|---|
| Claude Code | `workspace-harness@abimanyupramukti-plugins` via `claude plugin` | `SessionStart` hook: the `<workspace_harness>` block and `.context/` setup in every session, and approved plans saved to `.context/plans/` |
| Codex | the same plugin via `codex plugin` | The same `SessionStart` hook. No plan saving, because Codex has no plan approval tool |
| Paseo | the Paseo plugin from `plugins/workspace-harness/apps/paseo` | The block for every provider Paseo launches, plan saving, Claude task tools, and the Progress tab |

Conductor and Supacode run Claude Code or Codex underneath, so they get the harness from the
agent target. Only Paseo has its own target today. When the Paseo plugin is installed it sets
`WORKSPACE_HARNESS_INJECTED`, and the agent hooks stay quiet in Paseo sessions, so installing
both never gives a session two blocks.

## 1. Detect the setup

Run the bundled detector. It is read-only and prints JSON:

```bash
node "<this skill's directory>/scripts/detect.mts"
```

It reports which agent CLIs exist (`claude`, `codex`), whether this marketplace is added, which
apps exist (Paseo with its daemon state and `pluginsEnabled`, Conductor, Supacode) and what is
already installed. Read the result before proposing anything: the user's request is about
*their* machine, and a target for an agent or app they don't have is noise.

## 2. Propose the targets

Show a short table: each available target, whether it's installed, and what you'd do. A target
that is already installed and running needs nothing. Say so and move on; reinstalling only
risks breaking a working setup. Then ask which to install, unless the user already named them.
Recommend:

- **Claude Code** whenever `claude` is available. It also covers Conductor and Supacode.
- **Codex** only when `codex` is on the PATH. Conductor bundles its own Codex binary, which
  doesn't count as an install the user can manage.
- **Paseo** when Paseo is present. It is the only way to get the Progress tab and the block for
  non-Claude providers in Paseo.

## 3. Install

Installing runs hooks and plugin code unsandboxed with the user's permissions. Say so once,
before the first install command.

**Claude Code**

```bash
claude plugin marketplace add abimanyupramukti/plugins   # only if detect says it isn't added
claude plugin marketplace update abimanyupramukti-plugins
claude plugin install workspace-harness@abimanyupramukti-plugins
```

The hook loads in **new** sessions. The current session doesn't have it, so test in a fresh one.

If the detector reports `harnessInMarketplace: false`, the user's marketplace copy predates the
harness: it only exists in a branch or working copy, and `claude plugin install` would fail with
"plugin not found". Say that plainly and offer two routes:

- **Try it now, this session only:** `claude --plugin-dir <checkout>/plugins/workspace-harness`.
  Nothing is installed, so Conductor and Supacode don't get it.
- **Install for real once it's on `main`:** the marketplace update and install above.

Don't remove the user's GitHub marketplace and re-add it from a local checkout to get around
this. Their other plugins come from that marketplace, and swapping it ties every plugin to
whatever branch the checkout happens to be on.

**Codex**

```bash
codex plugin marketplace add abimanyupramukti/plugins    # if not added
codex plugin add workspace-harness@abimanyupramukti-plugins
```

Codex won't run plugin hooks until the user approves them. Tell them to open Codex, run
`/hooks`, and trust the workspace-harness hooks. Approval is tied to a hash of each hook, so
every plugin update needs approving again. Check `codex plugin --help` if a subcommand differs;
Codex's CLI changes often.

**Paseo**

1. If `pluginsEnabled` isn't `true`, stop and ask before changing it. Use this warning: *Plugins
   are trusted, unsandboxed code. Backend plugin code can access your daemon machine, including
   files, processes, credentials, and network services. Client plugin code runs inside the Paseo
   app. May I enable plugins on this daemon?* On a yes, set the root `pluginsEnabled: true` in
   `<daemon home>/config.json` (keep everything else), then run `paseo reload --json`.
2. If the daemon is stopped, ask the user to open Paseo. Don't restart a running daemon: it
   would kill agents that are working, possibly including the one running this skill.
3. Install:

   ```bash
   paseo plugin install github:abimanyupramukti/plugins:plugins/workspace-harness/apps/paseo
   ```

   Add `--ref <branch>` to test an unmerged branch. To develop locally, install from the folder
   path and run `paseo plugin reload workspace-harness` after edits. A path install and a Git
   install share the id `workspace-harness`, so run `paseo plugin remove workspace-harness`
   before switching between them.

## 4. Verify each target

Don't report success from the install command alone. Check what the user will actually see.
In the final reply, describe only what you actually ran as done ("removed", "installed"), and
present anything you didn't run as a command for the user. If you were told not to run changes,
or a command was skipped or failed, the reply says so. The user acts on your reply, so a
claimed install that never happened leaves them with a broken setup they think works.

| Target | Check | Pass |
|---|---|---|
| Claude Code | `claude -p "Quote your <workspace_harness> block verbatim."` in a git repo | The block names the repo, branch and base branch |
| Claude Code | `git check-ignore -v .context/x` in that repo | Reports `.git/info/exclude` |
| Codex | New session after `/hooks` approval: ask it to quote `<workspace_harness>` | Same block |
| Paseo | `paseo plugin ls` | `workspace-harness` is `running` with no error |
| Paseo | `paseo plugin logs workspace-harness` | `Plugin ready`, no errors |
| Paseo | New agent: ask it to quote `<paseo_workspace_harness>` | Exactly one block, under the Paseo tag |
| Conductor | New chat in a Conductor workspace: ask for `<workspace_harness>` | The block says "a Conductor workspace" |

If Conductor shows no block, Conductor may not be loading user plugins in its agent sessions.
Tell the user plainly rather than retrying installs; the other targets are unaffected.

## Update

```bash
claude plugin marketplace update abimanyupramukti-plugins && claude plugin update workspace-harness@abimanyupramukti-plugins
paseo plugin update workspace-harness
```

For Codex, reinstall the plugin and approve the changed hooks with `/hooks` again. Agents pick
up changes in new sessions.

## Uninstall

```bash
claude plugin uninstall workspace-harness@abimanyupramukti-plugins
paseo plugin remove workspace-harness
```

For Codex, use the matching `codex plugin` removal subcommand. Uninstalling leaves existing
`.context/` folders and their `.git/info/exclude` lines in place, since they may hold the
user's notes and plans. Mention this, and remove them only if asked.

## Troubleshooting

- **No block in a Paseo session even though the agent plugin is installed.** Expected when the
  Paseo plugin is installed: it injects the block itself under `<paseo_workspace_harness>`.
- **Two blocks.** One app integration predates `WORKSPACE_HARNESS_INJECTED`. Update both targets.
- **Progress tab empty.** The Paseo plugin turns on Claude's task tools
  (`CLAUDE_CODE_ENABLE_TODO_TOOLS=1`) when a session opens, so agents started before the
  install need restarting. Other providers only show tasks if they report a task list.
- **Subagents show status but no steps.** Step detail comes from Claude Code's subagent
  transcripts in `~/.claude/projects/<project>/<session>/subagents/` (or `$CLAUDE_CONFIG_DIR`).
  Other providers, and Claude setups that write transcripts elsewhere, show status only.
- **No Background section.** Background commands come from the Claude session's transcript,
  `~/.claude/projects/<project>/<session>.jsonl`, and the output file each command streams to.
  Other providers have no Background section.
- **No Now line, or a Now line without output.** The step and output come from the Claude
  session transcript and the file Claude Code streams a foreground command to under
  `/tmp/claude-<uid>/<project>/<session>/tasks/`, which it deletes when the command ends. Output
  is left out when several commands run at once and their files can't be told apart. Other
  providers have no Now line.
- **Agent marked stalled while it works.** The flag means five minutes with no new step, no
  command output, and no activity Paseo reports, counted from the end of a foreground command's
  timeout. A step other than a foreground command, such as a long MCP call, still trips it after
  five quiet minutes; Nudge only adds a message and leaves the step running.
- **Nudge did nothing.** The card shows "👋 Nudged … ago" once the message is sent, or "❌ Nudge
  failed" with the reason. A running agent reads the nudge only after its current step returns.
  Use Interrupt for a step that is hung. A closed agent can't be nudged.
- **Skill paths missing from the block.** The block lists only skills installed through Claude
  Code (`~/.claude/plugins/installed_plugins.json`). Install `git-workflow` and `swift-ios` from
  this marketplace.
