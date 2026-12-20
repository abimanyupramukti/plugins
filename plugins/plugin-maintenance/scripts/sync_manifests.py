#!/usr/bin/env python3
import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

SHARED_FIELDS = ("name", "version", "description", "author", "repository", "license", "keywords")
CATALOG_FIELDS = ("description", "keywords", "author", "repository", "license")
CLAUDE_ADAPTER = ".claude-plugin/plugin.json"
CODEX_ADAPTER = ".codex-plugin/plugin.json"
CATALOGS = ("marketplace.json", ".claude-plugin/marketplace.json", ".agents/plugins/marketplace.json")
BUMP_PARTS = ("major", "minor", "patch")
SEMVER = re.compile(r"^\d+\.\d+\.\d+$")


def read_json(path):
    return json.loads(path.read_text())


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


def base_version(version):
    return str(version or "").split("+")[0]


def codex_version(version, current, now):
    if base_version(current) == version and "+codex." in str(current):
        return current
    return f"{version}+codex.{now:%Y%m%d%H%M%S}"


def bumped(version, part):
    major, minor, patch = (int(number) for number in version.split("."))
    if part == "major":
        return f"{major + 1}.0.0"
    if part == "minor":
        return f"{major}.{minor + 1}.0"
    return f"{major}.{minor}.{patch + 1}"


def plugin_dirs(root):
    return sorted(path for path in (root / "plugins").iterdir() if (path / "plugin.json").is_file())


def display_name(neutral):
    return neutral.get("interface", {}).get("displayName")


def with_display_name(adapter, rel, name):
    if name is None:
        return adapter
    if rel == CODEX_ADAPTER:
        return {**adapter, "interface": {**adapter.get("interface", {}), "displayName": name}}
    return {**adapter, "displayName": name}


def synced_adapter(neutral, adapter, rel, now):
    result = dict(adapter)
    for field in SHARED_FIELDS:
        if field not in neutral:
            continue
        if field == "version" and rel == CODEX_ADAPTER:
            result[field] = codex_version(neutral["version"], adapter.get("version"), now)
        else:
            result[field] = neutral[field]
    return with_display_name(result, rel, display_name(neutral))


def synced_catalog(catalog, neutrals):
    result = json.loads(json.dumps(catalog))
    for entry in result.get("plugins", []):
        neutral = neutrals.get(entry.get("name"))
        if neutral is None:
            continue
        for field in CATALOG_FIELDS:
            if field in entry and field in neutral:
                entry[field] = neutral[field]
        if "displayName" in entry and display_name(neutral) is not None:
            entry["displayName"] = display_name(neutral)
    return result


def planned_writes(root, now):
    neutrals = {}
    writes = []
    for plugin in plugin_dirs(root):
        neutral = read_json(plugin / "plugin.json")
        neutrals[plugin.name] = neutral
        for rel in (CLAUDE_ADAPTER, CODEX_ADAPTER):
            path = plugin / rel
            if path.is_file():
                current = read_json(path)
                wanted = synced_adapter(neutral, current, rel, now)
                if wanted != current:
                    writes.append((path, current, wanted))
    for rel in CATALOGS:
        path = root / rel
        if path.is_file():
            current = read_json(path)
            wanted = synced_catalog(current, neutrals)
            if wanted != current:
                writes.append((path, current, wanted))
    return writes


def changed_fields(current, wanted):
    return [key for key in dict.fromkeys([*current, *wanted]) if current.get(key) != wanted.get(key)]


def drift(root, path, current, wanted):
    where = path.relative_to(root)
    if isinstance(wanted.get("plugins"), list):
        before = {entry.get("name"): entry for entry in current.get("plugins", [])}
        return [
            f"{where}: {entry.get('name')}.{field}"
            for entry in wanted["plugins"]
            for field in changed_fields(before.get(entry.get("name"), {}), entry)
        ]
    return [f"{where}: {field}" for field in changed_fields(current, wanted)]


def bump(root, spec, parser):
    plugin, _, part = spec.partition("=")
    if part not in BUMP_PARTS:
        parser.error(f"--bump {spec}: use <plugin>=patch, minor or major")
    path = root / "plugins" / plugin / "plugin.json"
    if not path.is_file():
        parser.error(f"--bump {spec}: {path.relative_to(root)} does not exist")
    neutral = read_json(path)
    version = base_version(neutral.get("version"))
    if not SEMVER.match(version):
        parser.error(f"--bump {spec}: version '{neutral.get('version')}' is not X.Y.Z")
    neutral["version"] = bumped(version, part)
    write_json(path, neutral)
    print(f"bumped {plugin} {version} -> {neutral['version']}")


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Copy the fields every adapter manifest and marketplace catalog shares "
        "(name, display name, version, description, author, repository, license, keywords) from each "
        "plugin's neutral plugin.json. The Codex version gets a fresh +codex.<UTC timestamp> "
        "only when the version changes."
    )
    parser.add_argument("repo", type=Path, help="marketplace repo root")
    parser.add_argument("--check", action="store_true", help="list drift and exit 1 instead of writing")
    parser.add_argument(
        "--bump",
        action="append",
        default=[],
        metavar="PLUGIN=PART",
        help="bump a plugin's neutral version (patch, minor or major) before syncing; repeatable",
    )
    args = parser.parse_args(argv)
    root = args.repo.resolve()
    if args.check and args.bump:
        parser.error("--check reads only; run --bump without it")
    for spec in args.bump:
        bump(root, spec, parser)
    writes = planned_writes(root, datetime.now(timezone.utc))
    if args.check:
        lines = [line for path, current, wanted in writes for line in drift(root, path, current, wanted)]
        for line in lines:
            print(f"drift  {line}")
        print(f"{len(lines)} drifted fields" if lines else "manifests in sync")
        return 1 if lines else 0
    for path, _, wanted in writes:
        write_json(path, wanted)
        print(f"wrote  {path.relative_to(root)}")
    if not writes:
        print("manifests in sync")
    return 0


if __name__ == "__main__":
    sys.exit(main())
