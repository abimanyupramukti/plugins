# Agent Plugins

Local Codex plugin marketplace for personal and future plugin development.

GitHub: https://github.com/abimanyupramukti/agent-plugins

## Layout

- `.agents/plugins/marketplace.json` defines the marketplace catalog.
- `plugins/<plugin-name>/` contains each plugin source.
- Each plugin contains `.codex-plugin/plugin.json`.

## Local Install

From a cloned copy of this repository:

```bash
codex plugin marketplace add .
codex plugin add swift-ios@agent-plugins
```

After updating plugin contents, reinstall the plugin and start a new Codex thread so updated skills are loaded.
