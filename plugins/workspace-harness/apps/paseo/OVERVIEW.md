Workspace harness gives every agent a short set of workspace rules and a shared scratch folder.

When an agent is created, the plugin adds a `<paseo_workspace_harness>` block to its system prompt. The block names the workspace directory, the branch, and the base branch, with the matching `git diff` and `gh pr create --base` commands. It also asks the agent to keep its branch name and to use Paseo's terminal tools for process output. The base branch comes from the base picked when Paseo created the worktree, and falls back to the remote's default branch.

The block also points every agent at the git-workflow skills for commits, pull requests, and branch syncing, and at the swift-ios:style-review skill when a change touches Swift. Each skill is listed with the path of its installed SKILL.md, read from Claude Code's `~/.claude/plugins/installed_plugins.json`. Agents that support skills load them by name. Other agents, such as Codex, read the file. A skill that is not installed is left out.

The plugin creates a `.context` directory in each workspace for notes, plans, screenshots, and handoff files between agents. It adds `.context/` to the repository's `.git/info/exclude`, which applies to every worktree of that repository and leaves `.gitignore` unchanged.

When you approve an agent's plan, the plugin saves it to `.context/plans/<date>-<title>.md`, so other agents and later sessions can read it. Rejected plans are not saved.

An Agent progress tab, also opened from the Command Center with "Open agent progress", shows the task list of every agent in the workspace, with done, in progress, and pending items. For each agent it also lists the subagents it started. For Claude agents it shows each subagent's step count, current step, its own task list, its result, and its recent steps, read from the subagent transcripts Claude Code keeps under `~/.claude/projects`. Other providers show subagent status only. It also lists the saved plans and refreshes every few seconds. Claude Code leaves its task tools off in sessions that Paseo starts, so the plugin sets `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` for Claude agents unless that variable is already set.

The plugin runs `git` locally in the workspace directory and sends nothing over the network. Paseo's internal helper agents, such as commit message generation, are skipped. If anything fails, the agent is created without the block.

Requires Paseo 0.11.2 or later.
