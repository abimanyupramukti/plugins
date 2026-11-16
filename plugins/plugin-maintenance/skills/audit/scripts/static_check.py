#!/usr/bin/env python3
"""Static checks for an agent-neutral plugin marketplace repo.

Usage: python3 static_check.py <repo-root>
Prints one line per finding: LEVEL  where  message. Exit 1 if any ERROR.
"""
import json
import re
import sys
from pathlib import Path

findings = []


def report(level, where, message):
    findings.append((level, str(where), message))


def load_json(path):
    try:
        return json.loads(path.read_text())
    except FileNotFoundError:
        report("ERROR", path, "missing")
    except json.JSONDecodeError as error:
        report("ERROR", path, f"invalid JSON: {error}")
    return None


def frontmatter(skill_md):
    text = skill_md.read_text()
    match = re.match(r"^---\n(.*?)\n---\n", text, re.S)
    if not match:
        return None, text
    fields = {}
    current = None
    for line in match.group(1).splitlines():
        key = re.match(r"^([a-zA-Z_-]+):\s*(.*)$", line)
        if key:
            current = key.group(1)
            fields[current] = key.group(2).strip()
        elif current:
            fields[current] += " " + line.strip()
    return fields, text


def main(root):
    plugins_dir = root / "plugins"
    plugin_names = sorted(p.name for p in plugins_dir.iterdir() if p.is_dir() and not p.name.startswith("."))

    catalogs = {
        "marketplace.json": root / "marketplace.json",
        ".claude-plugin/marketplace.json": root / ".claude-plugin" / "marketplace.json",
        ".agents/plugins/marketplace.json": root / ".agents" / "plugins" / "marketplace.json",
    }
    for label, path in catalogs.items():
        data = load_json(path)
        if data is None:
            continue
        listed = {p.get("name") for p in data.get("plugins", [])}
        for name in plugin_names:
            if name not in listed:
                report("ERROR", label, f"plugin '{name}' is not listed")
        for name in listed - set(plugin_names):
            report("ERROR", label, f"lists '{name}' but plugins/{name} does not exist")

    readme = (root / "README.md").read_text() if (root / "README.md").exists() else ""

    all_skills = {}
    for name in plugin_names:
        base = plugins_dir / name
        versions = {}
        for rel in ["plugin.json", ".claude-plugin/plugin.json", ".codex-plugin/plugin.json"]:
            data = load_json(base / rel)
            if data is None:
                continue
            if data.get("name") != name:
                report("ERROR", base / rel, f"name is '{data.get('name')}', folder is '{name}'")
            version = str(data.get("version", "")).split("+")[0]
            versions[rel] = version
        if len(set(versions.values())) > 1:
            report("ERROR", base, f"versions differ: {versions}")
        if f"`{name}`" not in readme:
            report("WARN", "README.md", f"no row for `{name}`")

        for skill_md in sorted((base / "skills").glob("*/SKILL.md")):
            fields, text = frontmatter(skill_md)
            folder = skill_md.parent.name
            all_skills[f"{name}:{folder}"] = (skill_md, text)
            if fields is None:
                report("ERROR", skill_md, "no YAML frontmatter")
                continue
            if fields.get("name") != folder:
                report("ERROR", skill_md, f"name '{fields.get('name')}' does not match folder '{folder}'")
            description = fields.get("description", "").lstrip(">-| ")
            if not description:
                report("ERROR", skill_md, "empty description")
            elif len(description) > 1024:
                report("WARN", skill_md, f"description is {len(description)} chars (limit is often 1024)")
            lines = text.count("\n")
            if lines > 500:
                report("WARN", skill_md, f"{lines} lines; move detail into references/")
            for ref in re.findall(r"`((?:references|scripts|assets)/[^`\s<>…*]+)`", text):
                in_own = (skill_md.parent / ref).exists()
                in_sibling = any((s / ref).exists() for s in (base / "skills").iterdir() if s.is_dir())
                if not in_own and not in_sibling:
                    report("ERROR", skill_md, f"points at {ref}, which does not exist")

    known_plugins = set(plugin_names)
    known_ids = set(all_skills)
    for name in plugin_names:
        for agent in (plugins_dir / name / ".claude-plugin" / "agents").glob("*.md"):
            known_ids.add(f"{name}:{agent.stem}")
    for key, (skill_md, text) in all_skills.items():
        for plugin, skill in re.findall(r"\b([a-z0-9-]+):([a-z0-9-]+)\b", text):
            if plugin in known_plugins and f"{plugin}:{skill}" not in known_ids:
                report("ERROR", skill_md, f"refers to {plugin}:{skill}, which does not exist")
        for model in re.findall(r"\bclaude-[a-z]+-\d[\w.-]*", text):
            report("INFO", skill_md, f"names model id {model}; check it is current")

    for level, where, message in findings:
        print(f"{level:5}  {where}  {message}")
    errors = sum(1 for f in findings if f[0] == "ERROR")
    print(f"\n{len(all_skills)} skills in {len(plugin_names)} plugins; {errors} errors, "
          f"{sum(1 for f in findings if f[0] == 'WARN')} warnings")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()))
