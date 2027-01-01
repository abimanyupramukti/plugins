# Abimanyu Pramukti Plugins

Agent-neutral marketplace for reusable coding-agent plugins and skills.
The shared plugin content is the source of truth; client-specific files are
thin compatibility adapters for agents that require their own manifest shape.

GitHub: https://github.com/abimanyupramukti/plugins

## Plugins

| Plugin | Skills | Use for |
|---|---|---|
| `swift-ios` | `style`, `build-component` + hook | Swift and iOS work. `style` writes and reviews Swift against one rule book (the review checks a change rule by rule) and answers what a project's Swift conventions are; `build-component` builds UIKit/SwiftUI components from a design, screenshot or idea with an architecture that fits the project's conventions. Both take the project's conventions from what it already has: its `AGENTS.md`/`CLAUDE.md` rules, lint and format configs, project files and code. In Claude Code, a hook lints each edited Swift file with SwiftLint when the repo has a `.swiftlint.yml`; it only reports, and Codex doesn't run it |
| `git-workflow` | `commit`, `sync`, `open-pr`, `merge`, `manage-lfs` + hooks | Atomic commits whose messages follow the repo's own convention (its commitlint config over its history), catching a branch up to its target without rewriting shared history, opening assigned, labelled, self-contained pull requests, and merging them (then deleting the branch) when no review, check or protection rule blocks it. It also sets up, repairs and removes Git LFS, proving files are stored as pointers. In Claude Code, hooks lint each new commit with the repo's commitlint, report files committed whole that belong in LFS, and check the assignee, labels and title of each PR opened with `gh` or opened or edited with T3 Code's tools; they only report, and Codex doesn't run them |
| `app-store-connect` | `setup`, `submit`, `build`, `diagnose`, `configure-ci`, `manage-testers`, `manage-signing` + read-only MCP server and write hook | The jobs around shipping an app through App Store Connect: getting API access working, sending a version to App Review (release notes, build, media, age rating, review details), making an Xcode Cloud build and delivering it to TestFlight groups, explaining why a build failed, changing or syncing Xcode Cloud workflows without losing settings the API can't see, managing TestFlight testers and beta review, and managing certificates, profiles, bundle IDs and devices. Skills read shared references checked against Apple's docs, and before every write you review a table of what will change, with every value sent. In Claude Code, a hook also asks you to confirm each write the helper is about to send; Codex doesn't run it |
| `workspace-harness` | `install`, `free-disk` + session hooks | The same workspace rules in every agent session (branch, base branch, these skills, a git-ignored `.context/` folder, no comments that describe code, changes scoped to the request), rejecting edits that add such comments, and saving approved plans to `.context/plans/`. In Claude Code, hooks also deny foreground polling loops and long sleeps, remind long sessions to keep a task list, and deny workflow agents with no model. Installs `visuals` with it for plan pages and checks. Frees disk space on a development Mac with a sized delete plan that keeps in-use simulators and worktrees with unsaved work, and deletes nothing until you approve |
| `visuals` | `render` + Stop hook | One look for every visual output. `render` turns a plan into one page (what needs you, steps marked done only with proof, open questions with their defaults, what changes for you and files changed outside the plan) and a markdown document into one page in the same look: lessons with quizzes and figures the reader plays after guessing, reference sheets, course maps, PR evidence with image comparisons, decision records and notes, with coloured code and Mermaid diagrams. A `Stop` hook runs each step's check command when the code changed and stops the agent once when a step it marked done fails; progress can mirror to the project's issue tracker. Its design tokens and core components ship as `assets/tokens.css` and `assets/components.css`, with a catalog in `references/components.md`, so any other HTML page matches |
| `project-workflow` | `build`, `explore`, `enforce`, `tidy` | How personal projects are built. `build` is one flow that starts at whichever phase a request is in: decide (grilling, `.context/DECISIONS.md` with current decisions only plus an append-only `decision-log.md`), brief a coding agent of any provider (model tier announced, a worktree only for code that runs, hard rules taken from the project, one brief per feedback round larger than a small change, a checkable `Done when` per change), run the work as waves of agents that only write code while the main session builds, tests, turns failures into the next round's tasks and commits, build UI from tokens and components with one look per state, and review before merging. `enforce` turns a repeated correction into one `CLAUDE.md` rule plus a static test or lint rule (never UI tests). `explore` runs a project whose goal is to find out what something can do as a lab notebook (Known, Open questions, Ideas, and decisions only when the user makes one, each marked reversible or not) and keeps a per-project knowledge base, captured as findings appear: one claim per entry with a level (tested, seen, read in code or docs, guess, disputed, disproved, superseded), its environment and folded evidence, with no opinions, and agents cite entries by ID in chat. `tidy` reorganizes and shrinks `.context/`, on request or when `build` offers it after a review round or a merge. Worktrees live in `.context/worktrees/`, and agents run in the background |
| `plugin-maintenance` | `create`, `audit`, `measure`, `update` | Keeping these plugins current as models and agent tools change: making a new skill or plugin by the rules below, with an eval case and a trigger test; a static check script (catalogs, manifests, skill names, descriptions split across lines, section pointers, contents lists, eval cases) plus a review against current docs for every skill, an optional with/without-skill comparison on the skills you pick, a keep / update / slim / retire verdict per skill, scoring real sessions with `measure` (time waited per request, check rounds, interruptions, corrections, limit hits) against an earlier run, with ranked improvements and an eval case for each skill failure you pick, built on a `session-stats.mts` script that uses no model, and turning what a working session taught into project-neutral skill changes, with version bumps through `sync_manifests.py`, shipped as a PR that is never merged automatically. `references/rules.md` holds the rules every plugin follows: skill, reference or hook; brief verb-first skill names; descriptions; section pointers and contents lists; agent usage (skills say what to do, and the user's own agent-usage rules say which tool and model do it) |
| `migration-workflow` | `plan`, `prepare`, `migrate`, `automate` + PR and Stop hooks | Large codebase migrations that replace an old API everywhere, with a profile for each kind of migration: turning a one-sentence request into a charted plan file or the right next step and keeping its records, preparing each item (audit, decide, owner sync, add the new API), migrating Tier A / Tier B slices with fixtures and before/after evidence as stacked PRs that stay accurate across rebases, deleting the old API with a final sweep, a hook that lints migration PRs before they open, and an automate mode that keeps going without stopping for OKs and logs every automatic choice for review |
| `learning` | `teach`, `show`, `review` | Learning something so that it stays. `teach` asks before it explains, one question at a time, and sets the pace by how you got to each answer; it starts from a topic or from an article. `show` keeps one page per topic, built by `visuals`: figures you play, each asking for a guess before it explains, and no answer to an idea you haven't tried. `review` asks again on later days, and a concept counts as known only after right answers on two different days. Evidence lives in your own concept notes, written only after a yes |
| `mcp-servers` | none; MCP servers only | The MCP servers every agent and account should have, listed once: the `xq` build queue, Figma, Atlassian (Jira and Confluence), Linear, Panggil and Slack |

Every plugin has one eval case per skill in `evals/<skill>/`. `claude plugin eval plugins/<plugin>`
runs each case with and without the plugin and reports the difference;
`plugin-maintenance:audit` uses them to spot skills the model no longer needs.

Whether skills load on their own depends on the model. Larger models load them from ordinary
requests: on Opus 5.5, `component-builder` (now `build-component`) loaded for 10 of 10 component requests and the
git-workflow skills for 14 of 15 commit and branch requests, with no false loads on near-misses.
Smaller models such as Haiku rarely load skills unprompted — invoke the skill by name there
(`/swift-ios:build-component` in Claude Code, `$build-component` in Codex). Once running,
`build-component` reads the project's conventions and its architecture guidance and loads
`style` before writing code.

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

In Claude Code, a `PreToolUse` hook (`hooks/before-asc-apply.mts`) asks you to confirm every
non-GET `scripts/asc.mts` call with `--apply`. The prompt starts with facts the hook reads from
the request: the step (`--step 2/3`), the action in plain words ("Change Xcode Cloud workflow
abc"), and each body field it touches with the value sent (long values cut short), with any list it
replaces marked. The agent's own
`--summary` comes last, labelled "Claude says". When the hook can't read the command it asks
anyway, and in `claude -p` that write is denied. Its logic is tested with
`node --test plugins/app-store-connect/tests/`.

### Shared servers

`mcp-servers` lists the servers that serve no single plugin. To add or change one, edit
`plugins/mcp-servers/.mcp.json`, make the same change in `.codex-plugin/plugin.json`, and bump the
version. A server that only one plugin's skills use belongs to that plugin instead.

- This repository is public, so never put a key, token or client secret in either file.
- Linear, Panggil and `figma-framelink` need no sign-in. `plugins/mcp-servers/mcp/server.mts` reads one
  key file per service, so every account and agent on the machine shares it. Save each key as one line
  in a file only you can read (mode 600), then restart the agent session:

  | Server | Key file | Where to create the key |
  |---|---|---|
  | `figma-framelink` | `~/.config/figma/token` | Figma: Settings → Security → Personal access tokens |
  | `linear` | `~/.config/linear/key` | Linear: Settings → Security & access → Personal API keys |
  | `panggil` | `~/.config/panggil/key` | Panggil.net |

  Without its key file, a server fails to start and names the file it needs. The script needs Node 22.18
  or later, and its tests run with `node --test plugins/mcp-servers/tests/`.
- `figma-framelink` runs [Framelink](https://github.com/GLips/Figma-Context-MCP), which only reads
  designs and downloads images. The official `figma` server can also write, but Figma refuses sign-in
  from agents it hasn't approved, such as Pi, and doesn't accept keys.
- Figma's official server, Atlassian and Slack ask for a browser sign-in on first use, once per account
  and agent. Atlassian accepts API tokens only when the organization's admin allows them.
- Slack has no automatic client registration, so its entry carries the public client ID from Slack's
  own Claude Code plugin. Messages sent through it are marked "Sent using Claude". Codex has no Slack
  entry, because that client ID is for Claude Code.
- `xq` runs from `/opt/homebrew/bin/xq` and fails to connect on a machine without it.

## Workspace Harness

`workspace-harness` is split into targets, so each agent or app gets only the part it can run:

| Target | What it adds | Where |
|---|---|---|
| Agent hooks (Claude Code, Codex) | A `SessionStart` hook adds the `<workspace_harness>` block and sets up `.context/` at the repository root; a hook on `ExitPlanMode` saves approved plans (Claude Code only, since Codex has no plan approval tool); a `PreToolUse` hook on `Write`, `Edit`, `NotebookEdit` and `Bash` rejects edits, and files a shell command writes from a heredoc, that add comments describing code, full-line, trailing or inline, allowing only tool directives such as `MARK:`, `TODO:` with a reason, linter directives, license headers and shebangs (Claude Code only; other agents get the rule from the block) | `hooks/`, `agent/` |

The shared logic is in `core/`, plain TypeScript that Node 22.18+ runs directly. `core/apps.mts`
is the app registry: each app has a detector (an environment variable the app sets), a block
tag, and optionally a base-branch source and extra instructions. Adding an app means adding an
entry there. The tests run with `node --test plugins/workspace-harness/tests/`. The harness
declares `visuals` as a dependency, so plan pages and plan checks come with it.

Install the plugin from this marketplace like the others, then ask the agent to install the
harness (the `workspace-harness:install` skill). It detects which agents and apps you have and
installs and checks the right targets.

## Visuals

`visuals` owns the look of every visual output, so pages stay the same whatever they are for.
A `Stop` hook (`hooks/check-plan.mts`, `core/checks.mts`) runs the `run:` commands of the tracked
plan's steps when the working tree or plan changed since the last check, records proof and drift in
the plan's `.progress.json`, and blocks once on a false "done", new drift or a board to sync. The
`render` skill's `scripts/render.mts` assembles one page from the parts in `template/`
(`core/assemble.mts`), filling it from a plan and its `.progress.json` (`core/visualize.mts`) into
`.context/visuals/<plan>.html`, or from a markdown file with `kind:` in its frontmatter
(`core/document.mts`, `core/document-page.mts`) into `.context/visuals/<course or kind>/<name>.html`;
`render.mts --all <folder>` builds every document under a folder. Its look is fixed in
`references/design.md`, and the document format is indexed in `references/documents/index.md`. The
design tokens and the component kit are generated into `assets/tokens.css`, `assets/components.css` and `references/components.md` (`scripts/build-tokens.mts`, from `core/components.mts`) for HTML made
outside the template. Code is coloured at build time (`core/highlight.mts`) and Mermaid is drawn at
build time by Pele 1.13.0, vendored with its MIT licence in `core/vendor/`. The tests run with
`node --test plugins/visuals/tests/`.

## Learning

`learning` started from Jane Street's
[`socratic-tutor`](https://github.com/janestreet/agent_skills/blob/master/socratic-tutor/SKILL.md)
skill (janestreet/agent_skills, MIT) and adds checks on later days, saved evidence and a page.
`scripts/concepts.mts` works out each concept's status and next check from the dated, labelled lines
in its note (`core/concept-notes.mts`), and lists what is due. A topic's page is a `lesson`
document with `sim` blocks, so `show` needs the `visuals` plugin; `teach` and `review` work without
it. The tests run with `node --test plugins/learning/tests/`.

## Migration Workflow Roles

`migration-workflow` names seven roles and the tier each runs on
(`references/roles.md`). The skills only use role names and tiers; each
adapter maps them to concrete models.

| Role | Runs as | Tier | Claude Code adapter |
|---|---|---|---|
| `planner`: charting in `plan`, `prepare` step 2 (Decide) | main session | strong | Opus, `claude --agent migration-workflow:planner` |
| `lead`: `migrate`, the other `prepare` steps, `plan`'s routing and records | main session | standard | Sonnet, `claude --agent migration-workflow:lead` |
| `auditor`: audits | subagent, read-only | fast | Haiku |
| `slice-inventory`: assigns each site's tier | subagent, read-only | standard | Sonnet |
| `tier-a-worker`: Tier A edits, adding the new API, deleting the old one | subagent | fast | Haiku |
| `tier-b-worker`: Tier B edits and evidence mocks | subagent | standard | Sonnet |
| `decider`: `automate`'s Decide and owner-sync choices | subagent, read-only | strong | Opus |

The shared briefs for the five subagent roles are in `references/roles/`.
The Claude Code agents in `agents/` add the model and tools and point at
those briefs. `planner` and `lead` have no prompt of their own, so they keep Claude Code's default
instructions and only set the model. The aliases always resolve to the latest version of each
model. Without `--agent`, pick the main session's model yourself.

Codex has no adapter for these yet. It spawns the briefs on whatever model it chooses.

Both hooks are Claude Code only. The Stop hook (`hooks/automate-stop.mts`) keeps the session going while
`.context/migration-automate.json` says automate is on, and lets it stop after a hard stop or three
continuations with no progress; in other agents, automate runs only as long as the session does. The
PreToolUse hook (`hooks/before-pr-create.mts`) runs `pr-lint` on `gh pr create` for a branch that starts
with the plan file's branch prefix, using its PR deny patterns, and blocks the PR when it fails; elsewhere,
run `pr-lint` by hand. Its logic is tested with `node --test plugins/migration-workflow/tests/`.

## Layout

- `marketplace.json` defines the neutral marketplace catalog.
- `plugins/<plugin-name>/` contains each plugin source.
- `plugins/<plugin-name>/plugin.json` defines neutral plugin metadata. It is the only manifest edited by hand: `plugins/plugin-maintenance/scripts/sync_manifests.py` copies its shared fields (name, display name, version, description, author, repository, license, keywords) to the adapters and catalogs.
- `.agents/plugins/marketplace.json` is the Codex marketplace adapter.
- `plugins/<plugin-name>/.codex-plugin/plugin.json` is the Codex plugin adapter.
- `.claude-plugin/marketplace.json` is the Claude Code marketplace adapter.
- `plugins/<plugin-name>/.claude-plugin/plugin.json` is the Claude Code plugin adapter.
- `plugins/<plugin-name>/agents/` holds Claude Code agent definitions that map a plugin's neutral roles to models; Claude Code loads them from this default folder.
- `plugins/<plugin-name>/references/` holds reference files shared by a plugin's skills; each skill step names the file and section to read.
- `plugins/<plugin-name>/scripts/` holds scripts that a plugin's skills run.

## Supported Agent Targets

- Codex: installable through the adapter files in `.agents/` and `.codex-plugin/`.
- Claude Code: installable through the adapter files in `.claude-plugin/`. Skills are auto-discovered from each plugin's `skills/` directory and namespaced as `<plugin-name>:<skill-name>` (e.g. `swift-ios:style`).
- Other agents: content-compatible when they can read `SKILL.md` files and bundled resources.

## Cross-Agent Conventions

- Keep `plugins/<plugin-name>/plugin.json` and skill `SKILL.md` files agent-neutral.
- Put only adapter-specific metadata and definitions in `.agents/`, `.codex-plugin/`, `.claude-plugin/`, or future agent manifest folders.
- Use `AGENTS.md` as the canonical shared project context file. `CLAUDE.md` remains supported for backward compatibility.
- Treat namespaced skill IDs such as `swift-ios:style` as canonical references. If an agent cannot invoke namespaced skills directly, read the referenced sibling skill's `SKILL.md` and follow it inline.

## Codex Local Install

From a cloned copy of this repository:

```bash
codex plugin marketplace add .
codex plugin add swift-ios@abimanyupramukti-plugins
codex plugin add git-workflow@abimanyupramukti-plugins
codex plugin add app-store-connect@abimanyupramukti-plugins
codex plugin add migration-workflow@abimanyupramukti-plugins
codex plugin add workspace-harness@abimanyupramukti-plugins
codex plugin add visuals@abimanyupramukti-plugins
codex plugin add project-workflow@abimanyupramukti-plugins
codex plugin add plugin-maintenance@abimanyupramukti-plugins
codex plugin add mcp-servers@abimanyupramukti-plugins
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
claude plugin install visuals@abimanyupramukti-plugins
claude plugin install project-workflow@abimanyupramukti-plugins
claude plugin install plugin-maintenance@abimanyupramukti-plugins
claude plugin install mcp-servers@abimanyupramukti-plugins
```

Or from inside a Claude Code session:

```
/plugin marketplace add ./path/to/plugins
/plugin install swift-ios@abimanyupramukti-plugins
/plugin install git-workflow@abimanyupramukti-plugins
/plugin install app-store-connect@abimanyupramukti-plugins
/plugin install migration-workflow@abimanyupramukti-plugins
/plugin install workspace-harness@abimanyupramukti-plugins
/plugin install visuals@abimanyupramukti-plugins
/plugin install project-workflow@abimanyupramukti-plugins
/plugin install plugin-maintenance@abimanyupramukti-plugins
/plugin install mcp-servers@abimanyupramukti-plugins
```

Validate the adapters before publishing with `claude plugin validate .` (marketplace)
and `claude plugin validate ./plugins/<plugin-name>` (plugin + skill frontmatter), for
each plugin. Note that `claude plugin validate` reads only the Claude adapter files, so
it does **not** catch version drift between a plugin's neutral `plugin.json` and its
adapters. Bump with `python3 -I plugins/plugin-maintenance/scripts/sync_manifests.py --bump <plugin>=<patch|minor|major> .`
and check drift with `--check`; `python3 -I plugins/plugin-maintenance/skills/audit/scripts/static_check.py .`
runs the remaining checks. After
updating plugin contents, run `claude plugin marketplace update abimanyupramukti-plugins`
and start a new session so updated skills are loaded.

## Adding Plugins

Add shared plugin content under `plugins/<plugin-name>/`, define the neutral
metadata in `plugins/<plugin-name>/plugin.json`, then add any client-specific
adapter manifests needed by supported agents.
