# Plugin Marketplace

Agent-agnostic marketplace for reusable coding-agent plugins and skills.
The canonical marketplace metadata is neutral; client-specific files are
compatibility adapters for agents that require their own manifest shape.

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
