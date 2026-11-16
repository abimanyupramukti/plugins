#!/usr/bin/env python3
"""Resolve Swift Project Context from AGENTS.md / CLAUDE.md and project files."""

from __future__ import annotations

import argparse
import re
from dataclasses import dataclass, field
from pathlib import Path


SUPPORTED_CONTEXT_FILES = ("AGENTS.md", "CLAUDE.md")

STYLE_DEFAULTS = {
    "type prefix": "not specified — no project prefix enforced",
    "line length": "100 (default)",
    "indentation": "4 spaces (default)",
    "layout system": "NSLayoutConstraint (default)",
    "callback style": "delegate (default)",
    "viewmodel binding": "closure (default)",
    "subview lifecycle": "lazy (default)",
}

PLATFORM_KEYS = {
    "IPHONEOS_DEPLOYMENT_TARGET": "iOS",
    "MACOSX_DEPLOYMENT_TARGET": "macOS",
    "WATCHOS_DEPLOYMENT_TARGET": "watchOS",
    "TVOS_DEPLOYMENT_TARGET": "tvOS",
    "XROS_DEPLOYMENT_TARGET": "visionOS",
}

PACKAGE_PLATFORM_NAMES = {
    "iOS": "iOS",
    "macOS": "macOS",
    "watchOS": "watchOS",
    "tvOS": "tvOS",
    "visionOS": "visionOS",
}

# Directories holding vendored or generated Xcode projects whose SWIFT_VERSION
# and *_DEPLOYMENT_TARGET values must NOT be read as the project's own — e.g.
# CocoaPods' Pods.xcodeproj commonly floors iOS far below what the app targets,
# which would make the reported deployment target (a minimum) wrong. Pruning
# these keeps auto-discovery accurate.
VENDORED_DIR_PARTS = frozenset(
    {"Pods", "Carthage", "Checkouts", ".build", "DerivedData", ".git"}
)


def iter_project_pbxproj(project_root: Path):
    """Yield project.pbxproj paths under an *.xcodeproj, skipping vendored/generated projects."""
    for path in project_root.rglob("project.pbxproj"):
        if ".xcodeproj" not in path.parent.name:
            continue
        # Check only the segments *below* project_root, so a vendored-looking
        # name in the project's own absolute path can't prune everything.
        if VENDORED_DIR_PARTS.intersection(path.relative_to(project_root).parts):
            continue
        yield path


@dataclass
class ContextFile:
    path: Path
    has_section: bool = False
    style: dict[str, str] = field(default_factory=dict)
    tooling: dict[str, str] = field(default_factory=dict)
    codebase: dict[str, str] = field(default_factory=dict)
    conventions: list[str] = field(default_factory=list)


def normalize_key(value: str) -> str:
    return re.sub(r"\s+", " ", value.strip()).lower()


def strip_markdown(value: str) -> str:
    value = value.strip()
    if value.startswith("`") and value.endswith("`") and len(value) >= 2:
        value = value[1:-1]
    return value.strip()


def version_tuple(value: str) -> tuple[int, ...]:
    return tuple(int(part) for part in re.findall(r"\d+", value))


def min_version(values: list[str]) -> str:
    return min(values, key=version_tuple)


def max_version(values: list[str]) -> str:
    return max(values, key=version_tuple)


def sorted_versions(values: list[str]) -> list[str]:
    return sorted(set(values), key=version_tuple)


def find_context_files(start: Path) -> tuple[list[Path], Path, str]:
    current = start.expanduser().resolve()
    if current.is_file():
        current = current.parent

    home = Path.home().resolve()
    found: list[Path] = []

    while True:
        for name in SUPPORTED_CONTEXT_FILES:
            candidate = current / name
            if candidate.exists():
                found.append(candidate)

        if (current / ".git").exists():
            return found, current, f"git root path {current}"
        if current == home:
            return found, current, "HOME"
        if current.parent == current:
            return found, current, "filesystem root"

        current = current.parent


def extract_swift_context(text: str) -> dict[str, list[str]] | None:
    lines = text.splitlines()
    start_index = None

    for index, line in enumerate(lines):
        if line.strip() == "## Swift Project Context":
            start_index = index + 1
            break

    if start_index is None:
        return None

    sections: dict[str, list[str]] = {}
    current_section: str | None = None

    for line in lines[start_index:]:
        stripped = line.strip()
        if stripped.startswith("## ") and not stripped.startswith("### "):
            break
        if stripped.startswith("### "):
            current_section = stripped[4:].strip()
            sections.setdefault(current_section, [])
            continue
        if current_section:
            sections[current_section].append(line)

    return sections


def parse_key_values(lines: list[str]) -> dict[str, str]:
    result: dict[str, str] = {}
    for line in lines:
        match = re.match(r"^\s*[-*]\s+([^:]+):\s*(.+?)\s*$", line)
        if not match:
            continue
        key = match.group(1).strip()
        value = strip_markdown(match.group(2))
        result[key] = value
    return result


def parse_context_file(path: Path) -> ContextFile:
    parsed = ContextFile(path=path)
    sections = extract_swift_context(path.read_text())
    if sections is None:
        return parsed

    parsed.has_section = True
    for name, lines in sections.items():
        normalized = normalize_key(name)
        if normalized == "style":
            parsed.style = parse_key_values(lines)
        elif normalized == "tooling":
            parsed.tooling = parse_key_values(lines)
        elif normalized == "codebase":
            parsed.codebase = parse_key_values(lines)
        elif normalized == "conventions":
            parsed.conventions = [line.rstrip() for line in lines if line.strip()]

    return parsed


def path_depth(path: Path) -> int:
    return len(path.resolve().parts)


def merge_keyed(contexts: list[ContextFile], section: str) -> dict[str, tuple[str, Path, str]]:
    # Root-to-leaf within each file type lets more local files override broader files.
    # CLAUDE.md loads first for compatibility; AGENTS.md then wins as the shared contract.
    merged: dict[str, tuple[str, Path, str]] = {}
    for file_name in ("CLAUDE.md", "AGENTS.md"):
        matching = sorted(
            [context for context in contexts if context.path.name == file_name and context.has_section],
            key=lambda context: path_depth(context.path),
        )
        for context in matching:
            values = getattr(context, section)
            for key, value in values.items():
                merged[normalize_key(key)] = (value, context.path, key)
    return merged


def merge_conventions(contexts: list[ContextFile]) -> list[str]:
    lines: list[str] = []
    for file_name in ("CLAUDE.md", "AGENTS.md"):
        matching = sorted(
            [context for context in contexts if context.path.name == file_name and context.has_section],
            key=lambda context: path_depth(context.path),
        )
        for context in matching:
            if context.conventions:
                if lines:
                    lines.append("")
                lines.extend(context.conventions)
    return lines


def resolve_tooling_path(value: str, source: Path) -> str:
    candidate = Path(value).expanduser()
    if candidate.is_absolute():
        return str(candidate)
    return str((source.parent / candidate).resolve())


def package_swift_version(project_root: Path) -> tuple[str, str, list[str]] | None:
    package = project_root / "Package.swift"
    if not package.exists():
        return None
    first_line = package.read_text(errors="ignore").splitlines()[0:1]
    if not first_line:
        return None
    match = re.match(r"\s*//\s*swift-tools-version:\s*([0-9][0-9.]*)", first_line[0])
    if not match:
        return None
    return match.group(1), f"Package.swift (line 1)", []


def pbxproj_swift_version(project_root: Path) -> tuple[str, str, list[str]] | None:
    versions: list[tuple[str, Path]] = []
    for path in iter_project_pbxproj(project_root):
        text = path.read_text(errors="ignore")
        for match in re.finditer(r"SWIFT_VERSION\s*=\s*([0-9.]+)\s*;", text):
            versions.append((match.group(1), path))
    if not versions:
        return None
    highest = max_version([version for version, _ in versions])
    paths = sorted({str(path) for version, path in versions if version == highest})
    notes: list[str] = []
    unique_versions = sorted_versions([version for version, _ in versions])
    if len(unique_versions) > 1:
        notes.append(
            "Multiple SWIFT_VERSION values found: "
            f"{', '.join(unique_versions)}; using highest {highest}."
        )
    return highest, f"project.pbxproj at {paths[0]}", notes


XCODEGEN_PLATFORMS = ("iOS", "macOS", "watchOS", "tvOS", "visionOS")


def xcodegen_spec(project_root: Path) -> Path | None:
    """XcodeGen's project.yml, whose generated .xcodeproj is often not committed."""
    path = project_root / "project.yml"
    return path if path.exists() else None


def xcodegen_target_blocks(text: str) -> list[str]:
    """Split the `targets:` mapping into one text block per target."""
    match = re.search(r"^targets:\s*$", text, re.M)
    if not match:
        return []
    lines = text[match.end():].splitlines()
    body = [line for line in lines if line.strip()]
    if not body:
        return []
    indent = len(body[0]) - len(body[0].lstrip())
    blocks: list[list[str]] = []
    for line in lines:
        if line.strip() and len(line) - len(line.lstrip()) < indent:
            break  # next top-level key
        if line.strip() and len(line) - len(line.lstrip()) == indent:
            blocks.append([])
        if blocks:
            blocks[-1].append(line)
    return ["\n".join(block) for block in blocks]


def xcodegen_swift_version(project_root: Path) -> tuple[str, str, list[str]] | None:
    spec = xcodegen_spec(project_root)
    if not spec:
        return None
    versions = re.findall(r"SWIFT_VERSION:\s*[\"']?([0-9][0-9.]*)", spec.read_text(errors="ignore"))
    if not versions:
        return None
    highest = max_version(versions)
    notes: list[str] = []
    if len(set(versions)) > 1:
        notes.append(f"Multiple SWIFT_VERSION values in {spec}: {', '.join(sorted_versions(versions))}; using highest {highest}.")
    return highest, f"project.yml (XcodeGen) at {spec}", notes


def xcodegen_deployment_targets(project_root: Path) -> tuple[dict[str, str], str, list[str]] | None:
    spec = xcodegen_spec(project_root)
    if not spec:
        return None
    text = spec.read_text(errors="ignore")
    values: dict[str, list[str]] = {}
    platforms = "|".join(XCODEGEN_PLATFORMS)
    # options: deploymentTarget: { iOS: "16.0", ... } and per-target mappings
    for block in re.finditer(r"deploymentTarget:\s*\n((?:[ \t]+(?:%s):[^\n]*\n?)+)" % platforms, text):
        for platform, version in re.findall(r"(%s):\s*[\"']?([0-9][0-9.]*)" % platforms, block.group(1)):
            values.setdefault(platform, []).append(version)
    # per-target scalar: platform: iOS + deploymentTarget: "16.0"
    for block in xcodegen_target_blocks(text):
        platform = re.search(r"^\s+platform:\s*\[?\s*(%s)\b" % platforms, block, re.M)
        scalar = re.search(r"^\s+deploymentTarget:\s*[\"']?([0-9][0-9.]*)", block, re.M)
        if platform and scalar:
            values.setdefault(platform.group(1), []).append(scalar.group(1))
    # build settings: IPHONEOS_DEPLOYMENT_TARGET: 16.0
    for key, platform in PLATFORM_KEYS.items():
        values.setdefault(platform, []).extend(re.findall(rf"{key}:\s*[\"']?([0-9][0-9.]*)", text))
    values = {platform: found for platform, found in values.items() if found}
    if not values:
        return None
    targets = {platform: min_version(found) for platform, found in values.items()}
    notes = [
        f"Multiple {platform} deployment targets in {spec}: {', '.join(sorted_versions(found))}; using minimum {targets[platform]}."
        for platform, found in sorted(values.items()) if len(set(found)) > 1
    ]
    return targets, f"project.yml (XcodeGen) at {spec}", notes


def dot_swift_version(project_root: Path) -> tuple[str, str, list[str]] | None:
    path = project_root / ".swift-version"
    if not path.exists():
        return None
    value = path.read_text(errors="ignore").strip().splitlines()[0:1]
    if not value:
        return None
    return value[0].strip(), ".swift-version", []


def discover_swift_version(project_root: Path) -> tuple[str, str, list[str]]:
    for discover in (package_swift_version, xcodegen_swift_version, pbxproj_swift_version, dot_swift_version):
        result = discover(project_root)
        if result:
            return result
    return "not detected — safe baseline 5.10+", "not detected", []


def package_deployment_targets(project_root: Path) -> tuple[dict[str, str], str, list[str]] | None:
    package = project_root / "Package.swift"
    if not package.exists():
        return None
    text = package.read_text(errors="ignore")
    targets: dict[str, str] = {}
    pattern = (
        r'\.(iOS|macOS|watchOS|tvOS|visionOS)\s*\(\s*'
        r'(?:\.v|")?([0-9]+(?:[._][0-9]+)*)'
    )
    for platform, version in re.findall(pattern, text):
        targets[PACKAGE_PLATFORM_NAMES[platform]] = version.replace("_", ".")
    if not targets:
        return None
    return targets, "Package.swift platforms array", []


def pbxproj_deployment_targets(project_root: Path) -> tuple[dict[str, str], str, list[str]] | None:
    values: dict[str, list[str]] = {}
    source_paths: list[str] = []
    for path in iter_project_pbxproj(project_root):
        text = path.read_text(errors="ignore")
        for key, platform in PLATFORM_KEYS.items():
            for match in re.finditer(rf"{key}\s*=\s*([0-9.]+)\s*;", text):
                values.setdefault(platform, []).append(match.group(1))
                source_paths.append(str(path))
    if not values:
        return None
    targets = {platform: min_version(platform_values) for platform, platform_values in values.items()}
    notes: list[str] = []
    for platform, platform_values in sorted(values.items()):
        unique_values = sorted_versions(platform_values)
        if len(unique_values) > 1:
            notes.append(
                f"Multiple {platform} deployment targets found: "
                f"{', '.join(unique_values)}; using minimum {targets[platform]}."
            )
    source = f"project.pbxproj deployment settings at {sorted(set(source_paths))[0]}"
    return targets, source, notes


def discover_deployment_targets(project_root: Path) -> tuple[str, str, list[str]]:
    for discover in (package_deployment_targets, xcodegen_deployment_targets, pbxproj_deployment_targets):
        result = discover(project_root)
        if result:
            targets, source, notes = result
            ordered = [f"{platform} {targets[platform]}" for platform in sorted(targets)]
            return ", ".join(ordered), source, notes
    return "not detected — safe baseline iOS 17", "not detected", []


def get_merged_value(merged: dict[str, tuple[str, Path, str]], key: str) -> tuple[str, Path, str] | None:
    return merged.get(normalize_key(key))


def format_value(
    merged: dict[str, tuple[str, Path, str]],
    key: str,
    default: str,
    *,
    wrap_prefix: bool = False,
) -> str:
    value = get_merged_value(merged, key)
    if not value:
        return default
    text, source, _ = value
    if wrap_prefix and text != "not specified — no project prefix enforced":
        text = f"`{text}`"
    if source.name == "CLAUDE.md":
        text = f"{text} (from CLAUDE.md compatibility)"
    return text


def context_status(contexts: list[ContextFile], file_name: str) -> str:
    matching = [context for context in contexts if context.path.name == file_name]
    if not matching:
        return "not found"
    parsed = [context for context in matching if context.has_section]
    if parsed:
        paths = ", ".join(str(context.path) for context in parsed)
        return f"found and parsed at {paths}"
    paths = ", ".join(str(context.path) for context in matching)
    return f"found but no Swift Project Context section at {paths}"


def render_report(start: Path) -> str:
    context_paths, stop_path, stop_reason = find_context_files(start)
    contexts = [parse_context_file(path) for path in context_paths]
    parsed_contexts = [context for context in contexts if context.has_section]
    style = merge_keyed(parsed_contexts, "style")
    tooling = merge_keyed(parsed_contexts, "tooling")
    codebase = merge_keyed(parsed_contexts, "codebase")
    conventions = merge_conventions(parsed_contexts)

    swift_version, swift_version_source, swift_notes = discover_swift_version(stop_path)
    deployment_target, deployment_target_source, deployment_notes = discover_deployment_targets(stop_path)
    discovery_notes = [*swift_notes, *deployment_notes]

    manual_swift_version = get_merged_value(style, "Swift version")
    if manual_swift_version:
        manual_value, manual_source, _ = manual_swift_version
        if swift_version_source != "not detected":
            swift_version_source = f"context file {manual_source} (overrides {swift_version_source}: {swift_version})"
        else:
            swift_version_source = f"context file {manual_source}"
        swift_version = manual_value

    manual_deployment_target = get_merged_value(style, "Deployment target")
    if manual_deployment_target:
        manual_value, manual_source, _ = manual_deployment_target
        if deployment_target_source != "not detected":
            deployment_target_source = (
                f"context file {manual_source} (overrides {deployment_target_source}: "
                f"{deployment_target})"
            )
        else:
            deployment_target_source = f"context file {manual_source}"
        deployment_target = manual_value

    # Only annotate with a source when one was actually found; the "not detected"
    # baselines are self-describing, so a trailing "(not detected)" is redundant.
    swift_version_line = (
        swift_version
        if swift_version_source == "not detected"
        else f"{swift_version} ({swift_version_source})"
    )
    deployment_target_line = (
        deployment_target
        if deployment_target_source == "not detected"
        else f"{deployment_target} ({deployment_target_source})"
    )

    lines: list[str] = []
    if not parsed_contexts and context_paths:
        # The project documents itself, just not in this section: defaults may contradict it.
        unparsed = " and ".join(str(path) for path in context_paths)
        verb, noun = ("have", "those files") if len(context_paths) > 1 else ("has", "that file")
        lines.extend(
            [
                f"Warning: {unparsed} {verb} no `## Swift Project Context` section - the values below are generic defaults, not this project's.",
                f"Read {noun} and follow {'their' if len(context_paths) > 1 else 'its'} conventions wherever they differ from these defaults (callback style, type prefix, formatter, design system).",
                "Add a `## Swift Project Context` section to make them machine-readable; see the swift-ios plugin's `references/project-context-format.md`.",
                "",
            ]
        )
    elif not parsed_contexts:
        lines.extend(
            [
                "Warning: No project Swift context found - using generic defaults.",
                "Add a `## Swift Project Context` section to your project's AGENTS.md to customize. CLAUDE.md is also supported for compatibility.",
                "See the swift-ios plugin's `references/project-context-format.md` for the canonical format.",
                "",
            ]
        )

    lines.extend(
        [
            "## Resolved Style",
            f"- Type prefix: {format_value(style, 'Type prefix', STYLE_DEFAULTS['type prefix'], wrap_prefix=True)}",
            f"- Line length: {format_value(style, 'Line length', STYLE_DEFAULTS['line length'])}",
            f"- Indentation: {format_value(style, 'Indentation', STYLE_DEFAULTS['indentation'])}",
            f"- Layout system: {format_value(style, 'Layout system', STYLE_DEFAULTS['layout system'])}",
            f"- Callback style: {format_value(style, 'Callback style', STYLE_DEFAULTS['callback style'])}",
            f"- ViewModel binding: {format_value(style, 'ViewModel binding', STYLE_DEFAULTS['viewmodel binding'])}",
            f"- Subview lifecycle: {format_value(style, 'Subview lifecycle', STYLE_DEFAULTS['subview lifecycle'])}",
            f"- Swift version: {swift_version_line}",
            f"- Deployment target: {deployment_target_line}",
        ]
    )

    known_style = {
        "type prefix",
        "line length",
        "indentation",
        "layout system",
        "callback style",
        "viewmodel binding",
        "subview lifecycle",
        "swift version",
        "deployment target",
    }
    for normalized, (value, source, original_key) in sorted(style.items()):
        if normalized in known_style:
            continue
        suffix = " (from CLAUDE.md compatibility)" if source.name == "CLAUDE.md" else ""
        lines.append(f"- {original_key}: {value}{suffix}")

    lines.extend(["", "## Tooling Paths"])
    for key in ("SwiftLint config", "swift-format config"):
        value = get_merged_value(tooling, key)
        if value:
            text, source, _ = value
            suffix = " (from CLAUDE.md compatibility)" if source.name == "CLAUDE.md" else ""
            lines.append(f"- {key}: {resolve_tooling_path(text, source)}{suffix}")
        else:
            lines.append(f"- {key}: not specified")
    for normalized, (value, source, original_key) in sorted(tooling.items()):
        if normalized in {"swiftlint config", "swift-format config"}:
            continue
        suffix = " (from CLAUDE.md compatibility)" if source.name == "CLAUDE.md" else ""
        lines.append(f"- {original_key}: {resolve_tooling_path(value, source)}{suffix}")

    lines.extend(["", "## Codebase Pointers"])
    if codebase:
        for _, (value, source, original_key) in sorted(codebase.items()):
            suffix = " (from CLAUDE.md compatibility)" if source.name == "CLAUDE.md" else ""
            lines.append(f"- {original_key}: {value}{suffix}")
    else:
        lines.append("- not specified")

    lines.extend(["", "## Project Conventions"])
    lines.extend(conventions if conventions else ["(none specified)"])

    files_read = ", ".join(str(path) for path in context_paths) if context_paths else "none"
    lines.extend(
        [
            "",
            "## Discovery Notes",
            f"- Searched from: {start.expanduser().resolve()}",
            f"- Stopped at: {stop_reason}",
            f"- Files read: {files_read}",
            f"- AGENTS.md context: {context_status(contexts, 'AGENTS.md')}",
            f"- CLAUDE.md context: {context_status(contexts, 'CLAUDE.md')}",
            f"- Swift version source: {swift_version_source}",
            f"- Deployment target source: {deployment_target_source}",
        ]
    )
    lines.extend(f"- {note}" for note in discovery_notes)

    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description="Resolve Swift Project Context.")
    parser.add_argument(
        "start",
        nargs="?",
        default=".",
        help="Start directory or file path. Defaults to current directory.",
    )
    args = parser.parse_args()
    print(render_report(Path(args.start)), end="")


if __name__ == "__main__":
    main()
