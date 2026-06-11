# Plugin Marketplace

Agent-neutral marketplace for reusable coding-agent plugins and skills.
The shared plugin content is the source of truth; client-specific files are
thin compatibility adapters for agents that require their own manifest shape.

GitHub: https://github.com/abimanyupramukti/plugin-marketplace

## Layout

- `marketplace.json` defines the neutral marketplace catalog.
- `plugins/<plugin-name>/` contains each plugin source.
- `plugins/<plugin-name>/plugin.json` defines neutral plugin metadata.
- `.agents/plugins/marketplace.json` is the Codex marketplace adapter.
- `plugins/<plugin-name>/.codex-plugin/plugin.json` is the Codex plugin adapter.

## Supported Agent Targets

- Codex: installable through the adapter files in `.agents/` and `.codex-plugin/`.
- Claude: content-compatible through shared skill files and project-context conventions; no installable Claude manifest is defined in v1.
- Other agents: content-compatible when they can read `SKILL.md` files and bundled resources.

## Cross-Agent Conventions

- Keep `plugins/<plugin-name>/plugin.json` and skill `SKILL.md` files agent-neutral.
- Put only adapter-specific metadata in `.agents/`, `.codex-plugin/`, or future agent manifest folders.
- Use `AGENTS.md` as the canonical shared project context file. `CLAUDE.md` remains supported for backward compatibility.
- Treat namespaced skill IDs such as `swift-ios:project-context` as canonical references. If an agent cannot invoke namespaced skills directly, read the referenced sibling skill's `SKILL.md` and follow it inline.

## Codex Local Install

From a cloned copy of this repository:

```bash
codex plugin marketplace add .
codex plugin add swift-ios@plugin-marketplace
```

After updating plugin contents, reinstall the plugin and start a new Codex thread
so updated skills are loaded.

## Adding Plugins

Add shared plugin content under `plugins/<plugin-name>/`, define the neutral
metadata in `plugins/<plugin-name>/plugin.json`, then add any client-specific
adapter manifests needed by supported agents.
