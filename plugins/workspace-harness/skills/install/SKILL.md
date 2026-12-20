---
name: install
description: >-
  Installs, updates, checks or removes the workspace harness (the shared
  workspace rules block, .context/ folder and saved plans) for each coding
  agent and app on this machine. Use when setting it up, updating it or
  removing it, or when checking whether it works, for example when agents
  don't get the workspace block.
---

# Install the Workspace Harness

The harness has **targets**, and each one runs where it can:

| Target | Installs | Gives you |
|---|---|---|
| Claude Code | `workspace-harness@abimanyupramukti-plugins` via `claude plugin` | `SessionStart` hook: the `<workspace_harness>` block and `.context/` setup in every session, and approved plans saved to `.context/plans/`. Hooks that move closed questions out of prose into selectable options, deny foreground polling and workflow agents with no model, and remind long sessions to keep a task list |
| Codex | the same plugin via `codex plugin` | The same `SessionStart` hook. No plan saving, because Codex has no plan approval tool. The question, polling, task and workflow hooks are written for Claude Code's tools and untested in Codex |

Conductor and Supacode run Claude Code or Codex underneath, so they get the harness from the
agent target.

## 1. Detect the setup

Run the bundled detector. It is read-only and prints JSON:

```bash
node "<this skill's directory>/scripts/detect.mts"
```

It reports which agent CLIs exist (`claude`, `codex`), whether this marketplace is added, which
apps exist (Conductor, Supacode) and what is
already installed. Read the result before proposing anything: the user's request is about
*their* machine, and a target for an agent or app they don't have is noise.

## 2. Propose the targets

Show a short table: each available target, whether it's installed, and what you'd do. A target
that is already installed and running needs nothing. Say so and move on; reinstalling only
risks breaking a working setup. Then ask which to install, unless the user already named them.
With more than one target available, give one option per target, and wait. Recommend:

- **Claude Code** whenever `claude` is available. It also covers Conductor and Supacode.
- **Codex** only when `codex` is on the PATH. Conductor bundles its own Codex binary, which
  doesn't count as an install the user can manage.

## 3. Install

Installing runs hooks unsandboxed with the user's permissions. Say so once,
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
Codex's CLI changes often. Before step 4, ask whether they approved (Approved / Skip the Codex
check), and wait. On a skip, or when they can't be asked, list the Codex check as a step for the
user, marked not run.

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
| Conductor | New chat in a Conductor workspace: ask for `<workspace_harness>` | The block says "a Conductor workspace" |
| Every target | New session: ask it to name the headings of its "Agent usage" instructions | It names them, so the user's agent-usage rules are loaded |

The skills in this marketplace carry no tool fallbacks of their own; the user's agent-usage
rules supply them. When `~/.config/agents/check-load.sh` exists, run it too: it prints nothing when
those rules load, and names each problem otherwise (an out-of-date generated file is fixed by
`~/.config/agents/build.sh`). When a session can't name the headings, or the script reports a
problem, say so plainly.

If Conductor shows no block, Conductor may not be loading user plugins in its agent sessions.
Tell the user plainly rather than retrying installs; the other targets are unaffected.

## Update

```bash
claude plugin marketplace update abimanyupramukti-plugins && claude plugin update workspace-harness@abimanyupramukti-plugins
```

For Codex, reinstall the plugin and approve the changed hooks with `/hooks` again. Agents pick
up changes in new sessions.

## Uninstall

```bash
claude plugin uninstall workspace-harness@abimanyupramukti-plugins
```

For Codex, use the matching `codex plugin` removal subcommand. Uninstalling leaves existing
`.context/` folders and their `.git/info/exclude` lines in place, since they may hold the
user's notes and plans. Mention this, and remove them only if asked.

## Troubleshooting

- **Skill paths missing from the block.** The block lists only skills installed through Claude
  Code (`~/.claude/plugins/installed_plugins.json`). Install `git-workflow` and `swift-ios` from
  this marketplace.
