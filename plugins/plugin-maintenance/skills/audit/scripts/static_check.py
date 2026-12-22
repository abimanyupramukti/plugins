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

CONTENTS_WINDOW = 40
CONTENTS_REQUIRED_OVER = 100
REFERENCE_WARN_OVER = 250
POINTER_PATH = re.compile(r"((?:\.\./)*(?:[\w.-]+/)*references/[\w./-]+\.md)")
SECTION_START = re.compile(r"^`?\s*§")
NUMBERED = re.compile(r"^(\d+(?:\.\d+)*)")
HEADING = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")
HEADING_NUMBER = re.compile(r"^§?\s?(\d+(?:\.\d+)*)\.?(?:\s|$)")
AGENT_TOOL_RULE = re.compile(
    r"\b(?-i:AskUserQuestion|TaskCreate|TaskUpdate|update_plan|run_in_background|delegate_task|schedule_task"
    r"|t3_background_wait|request_secret|send_to_user|html_preview|pull_request_(?:create|update))\b"
    r"|\b(?:question|subagent|preview|secret-input|show-to-user)\s+tool\b"
    r"|\b(?:when|if)\s+the\s+agent\s+(?:has|can\s+run)\s+(?:one|a)\b"
    r"|\bbackground\s+(?:shell\s+)?command|\bcompletion\s+notice|\blongest\s+timeout",
    re.I,
)
MODEL_NAME = re.compile(r"\b(?:haiku|sonnet|opus)\b", re.I)
MODEL_LINE = re.compile(r"^model:.*$", re.M)
USAGE_RULES = Path.home() / ".config" / "agents" / "agent-usage" / "usage.md"
TIER_ROW = re.compile(r"^\|\s*(fast|standard|strong)\s*\|[^|]*`(?:claude-)?([a-z]+)[-`]", re.M)
ROLE_ROW = re.compile(r"^\|\s*`([\w-]+)`\s*\|[^|]*\|\s*(fast|standard|strong)\s*\|", re.M)
NAME_END = re.compile(r"[.,;:()|]|\s[—–-]\s|\s(?:and|or)\s*$")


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


def without_fences(text):
    kept = []
    fenced = False
    for line in text.splitlines():
        if line.lstrip().startswith(("```", "~~~")):
            fenced = not fenced
            continue
        kept.append("" if fenced else line)
    return kept


def normalized(text):
    return re.sub(r"[^a-z0-9]+", " ", text.lower().replace("`", "")).strip()


def headings_of(path):
    found = []
    for line in without_fences(path.read_text()):
        match = HEADING.match(line)
        if match:
            title = match.group(2).strip()
            number = HEADING_NUMBER.match(title)
            name = title[number.end():] if number else title
            found.append((number.group(1) if number else None, normalized(name)))
    return found


def section_names(tail):
    names = []
    for match in re.finditer(r"§\s?([^§]*)", tail):
        names.append(match.group(1).strip())
    return names


def section_resolves(section, headings):
    number = NUMBERED.match(section)
    if number:
        return any(heading_number == number.group(1) for heading_number, _ in headings)
    cut = NAME_END.search(section)
    wanted = normalized(section[: cut.start()] if cut else section)
    if len(wanted) < 3:
        return True
    return any(
        name == wanted or wanted.startswith(name + " ") or name.startswith(wanted + " ")
        for _, name in headings
        if name
    )


def resolve_reference(source, ref, plugin_dir):
    candidates = [source.parent / ref]
    for parent in source.parents:
        if parent == plugin_dir.parent:
            break
        candidates.append(parent / ref)
    candidates += [skill / ref for skill in (plugin_dir / "skills").glob("*") if skill.is_dir()]
    return next((path.resolve() for path in candidates if path.is_file()), None)


def check_section_pointers(source, plugin_dir, root):
    text = "\n".join(without_fences(source.read_text()))
    cache = {}
    for line in text.splitlines():
        for match in POINTER_PATH.finditer(line):
            tail = line[match.end():]
            if not SECTION_START.match(tail):
                continue
            stop = re.search(r"`[^§]*`|\|", tail.lstrip("`"))
            tail = tail.lstrip("`")
            tail = tail[: stop.start()] if stop else tail
            target = resolve_reference(source, match.group(1), plugin_dir)
            if target is None:
                report("ERROR", source.relative_to(root), f"points at {match.group(1)}, which does not exist")
                continue
            headings = cache.setdefault(target, headings_of(target))
            for section in section_names(tail):
                if section and not section_resolves(section, headings):
                    report("ERROR", source.relative_to(root), f"points at {match.group(1)} §{section[:40]}, which matches no heading there")


def check_agent_usage(path, root):
    text = path.read_text()
    if path.parent.name == "agents":
        text = MODEL_LINE.sub("", text)
    for pattern, problem in ((AGENT_TOOL_RULE, "says how to use an agent tool"), (MODEL_NAME, "names a model")):
        for match in pattern.finditer(text):
            line = text.count("\n", 0, match.start()) + 1
            found = " ".join(match.group(0).split())
            report("ERROR", f"{path.relative_to(root)}:{line}", f"{problem} ('{found}'); say what to do and leave how to the agent-usage rules")


def check_role_models(plugin_dir, root):
    roles = plugin_dir / "references" / "roles.md"
    if not roles.is_file() or not USAGE_RULES.is_file():
        return
    model_of_tier = dict(TIER_ROW.findall(USAGE_RULES.read_text()))
    for role, tier in ROLE_ROW.findall(roles.read_text()):
        agent = plugin_dir / "agents" / f"{role}.md"
        model = re.search(r"^model:\s*(\S+)", agent.read_text(), re.M) if agent.is_file() else None
        if model and tier not in model_of_tier:
            report("ERROR", agent.relative_to(root), f"no model found for the {tier} tier in {USAGE_RULES}, so this role's model can't be checked")
        elif model and model.group(1) != model_of_tier[tier]:
            report("ERROR", agent.relative_to(root), f"model is {model.group(1)}, but the {tier} tier is {model_of_tier[tier]}")


def check_reference_size(path, root):
    lines = path.read_text().splitlines()
    if len(lines) > CONTENTS_REQUIRED_OVER and not any(
        re.match(r"^#{1,6}\s*contents\b", line, re.I) for line in lines[:CONTENTS_WINDOW]
    ):
        report("ERROR", path.relative_to(root), f"{len(lines)} lines and no contents list in the first {CONTENTS_WINDOW} lines")
    if len(lines) > REFERENCE_WARN_OVER:
        report("WARN", path.relative_to(root), f"{len(lines)} lines; split it so one read covers one topic")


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
            if not (base / "evals" / folder).is_dir():
                report("ERROR", skill_md, f"no eval case in evals/{folder}/")
            description = fields.get("description", "").lstrip(">-| ")
            if not description:
                report("ERROR", skill_md, "empty description")
            elif len(description) > 1024:
                report("WARN", skill_md, f"description is {len(description)} chars (limit is often 1024)")
            for split in re.findall(r"\w+- [a-z]\w*", description):
                report("ERROR", skill_md, f"description has a word split at a line break: '{split}'")
            lines = text.count("\n")
            if lines > 500:
                report("WARN", skill_md, f"{lines} lines; move detail into references/")
            for ref in re.findall(r"`((?:references|scripts|assets)/[^`\s<>…*]+)`", text):
                in_own = (skill_md.parent / ref).exists()
                in_sibling = any((s / ref).exists() for s in (base / "skills").iterdir() if s.is_dir())
                if not in_own and not in_sibling:
                    report("ERROR", skill_md, f"points at {ref}, which does not exist")

    for name in plugin_names:
        base = plugins_dir / name
        check_role_models(base, root)
        sources = sorted(
            path for path in base.rglob("*.md")
            if not ({"evals", "tests", "node_modules", "apps"} & set(path.relative_to(base).parts))
        )
        for source in sources:
            check_section_pointers(source, base, root)
            check_agent_usage(source, root)
            if "references" in source.relative_to(base).parts:
                check_reference_size(source, root)

    known_plugins = set(plugin_names)
    known_ids = set(all_skills)
    for name in plugin_names:
        for agent in (plugins_dir / name / "agents").glob("*.md"):
            known_ids.add(f"{name}:{agent.stem}")
    for key, (skill_md, text) in all_skills.items():
        for plugin, skill in re.findall(r"\b([a-z0-9-]+):([a-z0-9-]+)\b", text):
            if plugin in known_plugins and f"{plugin}:{skill}" not in known_ids:
                report("ERROR", skill_md, f"refers to {plugin}:{skill}, which does not exist")

    for level, where, message in findings:
        print(f"{level:5}  {where}  {message}")
    errors = sum(1 for f in findings if f[0] == "ERROR")
    print(f"\n{len(all_skills)} skills in {len(plugin_names)} plugins; {errors} errors, "
          f"{sum(1 for f in findings if f[0] == 'WARN')} warnings")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()))
