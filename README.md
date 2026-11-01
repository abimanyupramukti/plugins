# Abimanyu Pramukti Plugins

Agent-neutral marketplace for reusable coding-agent plugins and skills.
The shared plugin content is the source of truth; client-specific files are
thin compatibility adapters for agents that require their own manifest shape.

GitHub: https://github.com/abimanyupramukti/plugins

## Plugins

| Plugin | Skills | Use for |
|---|---|---|
| `swift-ios` | `project-context`, `style-guide`, `style-review`, `component-architecture`, `component-builder` | Swift and iOS style, project conventions, and UIKit/SwiftUI component work |
| `git-workflow` | `conventional-commits`, `commit-rules`, `branch-sync`, `pull-request`, `automerge` | Atomic commit boundaries, Conventional Commits v1.0.0 messages, resolving a repo's enforced commit types, catching a branch up to its target without rewriting shared history, opening assigned, labelled, self-contained pull requests, and merging them (then deleting the branch) when no review, check or protection rule blocks it |
| `app-store-connect` | `asc-api`, `xcode-cloud` + read-only MCP server | Calling the App Store Connect API (ES256 tokens, paging, rate limits, checking fields in Apple's docs) and reading or changing Xcode Cloud workflows, build runs, and CI environment variables without losing settings the API can't see |
| `clevertap` | `test-push` + TEST-project push MCP server | Sending CleverTap test pushes to your own 99.co iOS install: finding the newest objectId, preview-then-send with a single-use preview, checking Notification Viewed, explaining failures the API can't show, and walking a push deep-link matrix one case at a time |
| `workspace-harness` | `install` + session hooks + Paseo app plugin | The same workspace rules in every agent session (branch, base branch, these skills, a git-ignored `.context/` folder), saving approved plans to `.context/plans/`, and app integrations such as a Paseo Progress tab |
| `project-workflow` | `build-feature`, `enforce-rule`, `tidy-context` | How personal projects are built. `build-feature` is one flow that starts at whichever phase a request is in: decide (grilling, `.context/DECISIONS.md` with current decisions only plus an append-only `decision-log.md`), brief a coding agent of any provider (model tier announced, a worktree only for code that runs, hard rules taken from the project), build UI from tokens and components with one look per state, and review before merging. `enforce-rule` turns a repeated correction into one `CLAUDE.md` rule plus a static test or lint rule (never UI tests). `tidy-context` reorganizes and shrinks `.context/` on request |
| `plugin-maintenance` | `plugin-audit`, `plugin-update` | Keeping these plugins current as models and agent tools change: a static check script plus a review against current docs for every skill, an optional with/without-skill comparison on the skills you pick, a keep / update / slim / retire verdict per skill, and turning lessons from any project session into general skill changes (no project facts) with version bumps, shipped as a PR that is never merged automatically |
| `migration-workflow` | `start`, `charting`, `item-workflow`, `slice`, `shipping`, `autopilot` + Stop hook | Large codebase migrations (design tokens, UI components, networking, code style, UIKit to SwiftUI): turning a one-sentence request into the right next step, charting a destination and plan file, running each item through six steps, Tier A / Tier B slices with fixtures and before/after evidence, stacked PRs that stay accurate across rebases, and an autopilot mode that keeps going without stopping for OKs and logs every automatic choice for review |

Whether skills load on their own depends on the model. Larger models load them from ordinary
requests: on Opus 5.5, `component-builder` loaded for 10 of 10 component requests and the
git-workflow skills for 14 of 15 commit and branch requests, with no false loads on near-misses.
Smaller models such as Haiku rarely load skills unprompted — invoke the skill by name there
(`/swift-ios:component-builder` in Claude Code, `$component-builder` in Codex). Once running,
`component-builder` directs the model through `project-context`, `component-architecture`, and
`style-guide` before writing code.

## MCP Servers

`app-store-connect` ships a read-only MCP server (`plugins/app-store-connect/mcp/`) with tools
for apps, Xcode Cloud products, workflows, Xcode/macOS versions, repositories, branches, and
build runs with their errors and failing tests. It is plain TypeScript with no dependencies and
runs on Node 22.18 or later, so there is nothing to install or build.

It needs an App Store Connect API key. Run the setup helper once in a terminal:

```bash
node ./path/to/plugins/plugins/app-store-connect/mcp/setup.mts
```

It asks for the issuer ID and key ID, copies the `.p8` to
`~/.appstoreconnect/private_keys/AuthKey_<KEY_ID>.p8` (mode 600, where Apple's `altool` also
looks), writes `~/.appstoreconnect/config.json`, and makes one test request. The environment
variables `ASC_ISSUER_ID`, `ASC_KEY_ID`, and `ASC_PRIVATE_KEY_PATH` override the config file.
Restart the agent session afterwards. Without a key the server still starts; its tools answer
with the setup command.

Claude Code reads the server from the plugin's `.mcp.json`. The Codex adapter declares it
inline in `.codex-plugin/plugin.json`, because Codex does not expand `${CLAUDE_PLUGIN_ROOT}`.

`clevertap` ships an MCP server (`plugins/clevertap/mcp/`) that reaches only the CleverTap
TEST project (`TEST-7Z6-5Z4-R56Z`, sg1). Its passcode is kept in the login Keychain, and agents
never see it. Create a dedicated passcode in the dashboard (Settings → Passcode, name it
`claude-mcp`, 90-day expiry), then run the setup helper yourself in a terminal:

```bash
node ./path/to/plugins/plugins/clevertap/mcp/setup.mts
```

`security` prompts for the passcode with hidden input and saves it under service
`clevertap-mcp`, so it never reaches argv or shell history. Setup then makes one test request.
The server reads the passcode on each request, so re-running setup after the passcode expires
takes effect without a restart. Sending takes two steps: `preview_push` returns a summary and a
single-use `previewId`, and `send_push` accepts only that ID.

## Workspace Harness

`workspace-harness` is split into targets, so each agent or app gets only the part it can run:

| Target | What it adds | Where |
|---|---|---|
| Agent hooks (Claude Code, Codex) | A `SessionStart` hook adds the `<workspace_harness>` block and sets up `.context/`; a hook on `ExitPlanMode` saves approved plans (Claude Code only, since Codex has no plan approval tool) | `hooks/`, `agent/` |
| Paseo app | Puts the block in the system prompt for every provider, saves plans approved in Paseo, turns on Claude's task tools, and adds a Progress tab that flags stalled agents and can nudge them | `apps/paseo/` |

The shared logic is in `core/`, plain TypeScript that Node 22.18+ runs directly. `core/apps.mts`
is the app registry: each app has a detector (an environment variable the app sets), a block
tag, and optionally a base-branch source and extra instructions. Adding an app means adding an
entry there, plus an `apps/<id>/` folder if the app has its own UI to extend. When an app plugin
injects the block itself, it sets `WORKSPACE_HARNESS_INJECTED` and the agent hooks stay quiet.

Paseo only bundles code from a plugin's own `client/`, `server/` and `shared/` folders, so
`apps/paseo/server/core/` is a generated copy. After editing `core/`, run
`node plugins/workspace-harness/scripts/sync-core.mts`; `--check` fails when a copy is stale.

Install the plugin from this marketplace like the others, then ask the agent to install the
harness (the `workspace-harness:install` skill). It detects which agents and apps you have and
installs and checks the right targets. The Paseo target on its own:

```bash
paseo plugin install github:abimanyupramukti/plugins:plugins/workspace-harness/apps/paseo
```

## Migration Workflow Roles

`migration-workflow` names seven roles and the model size each runs on
(`skills/item-workflow/references/roles.md`). The skills only use role names and sizes; each
adapter maps them to concrete models.

| Role | Runs as | Size | Claude Code adapter |
|---|---|---|---|
| `planner`: charting, item step 2 (Decide) | main session | largest | Opus, `claude --agent migration-workflow:planner` |
| `lead`: slices, shipping, record-keeping | main session | mid-size | Sonnet, `claude --agent migration-workflow:lead` |
| `auditor`: audits | subagent, read-only | smallest | Haiku |
| `slice-inventory`: assigns each site's tier | subagent, read-only | mid-size | Sonnet |
| `tier-a-worker`: Tier A edits, item steps 4 and 6 | subagent | smallest | Haiku |
| `tier-b-worker`: Tier B edits and evidence | subagent | mid-size | Sonnet |
| `decider`: autopilot's Decide and owner-sync choices, when no advisor tool is available | subagent, read-only | largest | Opus |

The shared briefs for the five subagent roles are in `skills/item-workflow/references/roles/`.
The Claude Code adapter's agents in `.claude-plugin/agents/` add the model and tools and point at
those briefs. `planner` and `lead` have no prompt of their own, so they keep Claude Code's default
instructions and only set the model. The aliases always resolve to the latest version of each
model. Without `--agent`, or in Paseo, pick the main session's model yourself.

Codex has no adapter for these yet. It spawns the briefs on whatever model it chooses.

Autopilot's Stop hook (`hooks/autopilot-stop.mts`) is Claude Code only. It keeps the session going while
`.context/migration-autopilot.json` says autopilot is on, and lets it stop after a hard stop or three
continuations with no progress. In other agents, autopilot runs only as long as the session does.

The plugin doesn't choose an advisor. Whatever `advisorModel` you set (`/advisor`) applies to the
main session and to these agents, wherever the advisor ranks at or above the agent's model.

## Layout

- `marketplace.json` defines the neutral marketplace catalog.
- `plugins/<plugin-name>/` contains each plugin source.
- `plugins/<plugin-name>/plugin.json` defines neutral plugin metadata.
- `.agents/plugins/marketplace.json` is the Codex marketplace adapter.
- `plugins/<plugin-name>/.codex-plugin/plugin.json` is the Codex plugin adapter.
- `.claude-plugin/marketplace.json` is the Claude Code marketplace adapter.
- `plugins/<plugin-name>/.claude-plugin/plugin.json` is the Claude Code plugin adapter.
- `plugins/<plugin-name>/.claude-plugin/agents/` holds Claude Code agent definitions that map a plugin's neutral roles to models, listed in that adapter's `agents` key.
- `plugins/<plugin-name>/apps/<app>/` contains an app integration, such as a Paseo plugin with its own `paseo-plugin.json`.

## Supported Agent Targets

- Codex: installable through the adapter files in `.agents/` and `.codex-plugin/`.
- Claude Code: installable through the adapter files in `.claude-plugin/`. Skills are auto-discovered from each plugin's `skills/` directory and namespaced as `<plugin-name>:<skill-name>` (e.g. `swift-ios:project-context`).
- Other agents: content-compatible when they can read `SKILL.md` files and bundled resources.

## Cross-Agent Conventions

- Keep `plugins/<plugin-name>/plugin.json` and skill `SKILL.md` files agent-neutral.
- Put only adapter-specific metadata and definitions in `.agents/`, `.codex-plugin/`, `.claude-plugin/`, or future agent manifest folders.
- Use `AGENTS.md` as the canonical shared project context file. `CLAUDE.md` remains supported for backward compatibility.
- Treat namespaced skill IDs such as `swift-ios:project-context` as canonical references. If an agent cannot invoke namespaced skills directly, read the referenced sibling skill's `SKILL.md` and follow it inline.

## Codex Local Install

From a cloned copy of this repository:

```bash
codex plugin marketplace add .
codex plugin add swift-ios@abimanyupramukti-plugins
codex plugin add git-workflow@abimanyupramukti-plugins
codex plugin add app-store-connect@abimanyupramukti-plugins
codex plugin add migration-workflow@abimanyupramukti-plugins
codex plugin add workspace-harness@abimanyupramukti-plugins
```

After updating plugin contents, reinstall the plugin and start a new Codex thread
so updated skills are loaded.

## Claude Code Local Install

From a cloned copy of this repository (use the repo path, not a bare `.`):

```bash
claude plugin marketplace add ./path/to/plugins
claude plugin install swift-ios@abimanyupramukti-plugins
claude plugin install git-workflow@abimanyupramukti-plugins
claude plugin install app-store-connect@abimanyupramukti-plugins
claude plugin install migration-workflow@abimanyupramukti-plugins
claude plugin install workspace-harness@abimanyupramukti-plugins
```

Or from inside a Claude Code session:

```
/plugin marketplace add ./path/to/plugins
/plugin install swift-ios@abimanyupramukti-plugins
/plugin install git-workflow@abimanyupramukti-plugins
/plugin install app-store-connect@abimanyupramukti-plugins
/plugin install migration-workflow@abimanyupramukti-plugins
/plugin install workspace-harness@abimanyupramukti-plugins
```

Validate the adapters before publishing with `claude plugin validate .` (marketplace)
and `claude plugin validate ./plugins/<plugin-name>` (plugin + skill frontmatter), for
each plugin. Note that `claude plugin validate` reads only the Claude adapter files, so
it does **not** catch version drift between a plugin's neutral `plugin.json` and its
adapters — check those by hand when bumping a version. After
updating plugin contents, run `claude plugin marketplace update abimanyupramukti-plugins`
and start a new session so updated skills are loaded.

## Adding Plugins

Add shared plugin content under `plugins/<plugin-name>/`, define the neutral
metadata in `plugins/<plugin-name>/plugin.json`, then add any client-specific
adapter manifests needed by supported agents.
