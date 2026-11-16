---
name: project-context
description: >-
  Use when any Swift skill or task needs project-specific Swift configuration
  — type prefix, line length, indentation, base classes, design-system paths,
  layout system, callback style, ViewModel binding, Swift version, or
  deployment target — or when the user asks "what are this project's Swift
  conventions?", "what's the type prefix here?", or "where's the design
  system?".
---

# Swift Project Context

This skill discovers and parses project-specific Swift configuration from supported project context files in the current project: `AGENTS.md`, plus `CLAUDE.md` for compatibility with existing Claude projects. It is a pure oracle: it reads and reports; it does not generate code or enforce rules.

## Run the resolver now

Loading this skill does not give you the project's conventions — the report does. Before returning to the skill that sent you here, run:

```bash
python3 <this-skill-dir>/scripts/resolve_project_context.py <project-root>
```

`<this-skill-dir>` is the directory containing this `SKILL.md` (Claude Code shows it as the skill's base directory); `<project-root>` is the current working directory unless the user named another path. Use the printed report — its `## Resolved Style`, `## Codebase Pointers`, and `## Project Conventions` are what callers read. The script implements everything below. If it cannot run, follow the manual procedure in the rest of this file and produce the same report.

## Cross-Agent Contract

`AGENTS.md` is the canonical shared project context file for this marketplace. `CLAUDE.md` remains a compatibility input so existing Claude projects keep working.

When another skill says to invoke `swift-ios:project-context`, do one of these:

- If your agent supports direct skill invocation, invoke this skill, then run the resolver as above.
- If your agent only has file access, read this `SKILL.md` and either run the bundled resolver or follow the manual procedure inline.

## Discovery Algorithm

Walk up the directory tree from the current working directory (CWD). At each level:

1. Look for `AGENTS.md` and `CLAUDE.md` (both names, case-sensitive).
2. **Stop** when you reach a directory containing `.git/` (the git root) **or** when you reach `$HOME`. Never go above `$HOME`.
3. **Never read** `~/.claude/CLAUDE.md` or `~/.claude-personal/CLAUDE.md` — those are global Claude Code config files, not project files.
4. Collect all `AGENTS.md` and `CLAUDE.md` files found during the walk (there may be multiple levels, but typically you'll find files only at the project root).

If no supported context file is found in the entire walk, produce the fallback report (see Fallback section).

## Auto-Discovery: Swift Version & Deployment Target

`Swift version` and `Deployment target` are first-class values consumers need to gate version-specific recommendations (e.g., `@Observable` requires iOS 17+, Swift 6 strict concurrency requires Swift 6 toolchain, `NavigationStack` replaces `NavigationView` in iOS 16+). Few projects curate these in context files, so discover them directly from project sources.

### Discovery sources (in priority order)

**Swift version** — first match wins:

1. **`Package.swift`** at the project root, first line: `// swift-tools-version:5.10` (or `// swift-tools-version: 5.10`). This is the swift-tools-version, which is the most accurate signal for SPM-based projects.
2. **`project.yml`** (XcodeGen) — `SWIFT_VERSION: X.Y` under `settings`. XcodeGen generates the `.xcodeproj`, which is often not committed and can be stale, so the spec wins over it. If values disagree, report the highest.
3. **`*.xcodeproj/project.pbxproj`** — extract `SWIFT_VERSION = X.Y;` lines (skip vendored/generated projects under `Pods/`, `Carthage/`, `.build/`, `DerivedData/`). If multiple targets disagree, report the highest version found and note the disagreement in Discovery Notes.
4. **`.swift-version`** file at the project root — single line containing the version number (used by swiftenv and some CI configs).
5. If nothing found → "not detected — recommendations will use Swift 5.10+ as the safe baseline (Swift 6 toolchain, language mode 5)".

**Deployment target** — first match wins per platform:

1. **`Package.swift`** `platforms:` array — e.g., `platforms: [.iOS(.v17), .macOS(.v14)]`. Extract iOS, macOS, watchOS, tvOS, visionOS as available.
2. **`project.yml`** (XcodeGen) — `options: deploymentTarget:` per platform, each target's `platform` with its `deploymentTarget`, and `IPHONEOS_DEPLOYMENT_TARGET`-style settings. Report the minimum per platform.
3. **`*.xcodeproj/project.pbxproj`** — extract `IPHONEOS_DEPLOYMENT_TARGET`, `MACOSX_DEPLOYMENT_TARGET`, `WATCHOS_DEPLOYMENT_TARGET`, `TVOS_DEPLOYMENT_TARGET`, `XROS_DEPLOYMENT_TARGET` settings (skip vendored/generated projects under `Pods/`, `Carthage/`, `.build/`, `DerivedData/` — a Pod's low deployment floor must not override the app's). If multiple targets disagree, report the **minimum** (the floor the project must support).
4. If nothing found → "not detected — recommendations will use iOS 17 as the safe baseline".

### Override precedence

If a discovered `## Swift Project Context` block contains `Swift version` or `Deployment target` keys, the manual value **overrides** auto-discovery. This is the escape hatch for projects whose source files lie (e.g., Package.swift floor is iOS 13 for compatibility but production targets iOS 17). Always report the source in Discovery Notes:

- `Swift version: 6.0 (from context file, overrides Package.swift 5.10)`
- `Deployment target iOS: 17 (from Package.swift)`
- `Deployment target iOS: 16 (from project.pbxproj — Xcode project, IPHONEOS_DEPLOYMENT_TARGET)`

### Edge cases

- **Multi-platform projects**: report each platform's target separately under one heading.
- **Multi-target projects with different deployment targets**: report the minimum (the project's true floor) and note which target sets the floor.
- **Package.swift for tests only, app uses Xcode project**: prefer the Xcode project for deployment target; Package.swift's platforms may be artificially low.
- **No source files at all** (context-file-only project): fall back to manual keys or the safe baseline.

## Parsing

For each discovered file, search for a heading matching exactly `## Swift Project Context` (case-sensitive, `##` level). If the heading is absent, treat that file as having no Swift project context.

Under that heading, parse each `###`-level subsection by name:

| Subsection | Format | Contract |
|---|---|---|
| `### Style` | Key-value pairs (`- Key: Value`) | Parse as structured data; values are scalars |
| `### Tooling` | Key-value pairs with file paths | Paths are relative to the context file that declared them unless already absolute |
| `### Codebase` | Key-value pairs with paths plus optional symbol names | Paths are relative to the context file that declared them unless already absolute |
| `### Conventions` | Free-form prose (bullet list or paragraphs) | Preserve verbatim; do not interpret |

Ignore any content between `## Swift Project Context` and the first `###` subsection. Stop parsing when you reach the next `##`-level heading or end of file.

All four subsections are optional — a file may have only `### Style` and `### Conventions`, for example.

## Merging

If both `AGENTS.md` and `CLAUDE.md` contain a `## Swift Project Context` section, merge them:

- **`### Style`**: For each key, `AGENTS.md` wins on conflict because it is the shared cross-agent contract. Include all keys from both files; mark values sourced only from `CLAUDE.md` with `(from CLAUDE.md compatibility)`.
- **`### Tooling`**: Same merge rule — `AGENTS.md` wins on key collision.
- **`### Codebase`**: Same — `AGENTS.md` wins on key collision.
- **`### Conventions`**: Concatenate prose from both files. `CLAUDE.md` compatibility content comes first, then `AGENTS.md`, so shared agent-neutral rules can refine earlier Claude-only notes.

When multiple context files with the same name are found at different directory levels, process broader parent files first and let the file nearest to the starting path override keys from broader files of the same name.

## Output Format

Always return a report with exactly these five sections, even if some are empty:

```
## Resolved Style
- Type prefix: `<value>` (or "not specified — no project prefix enforced")
- Line length: <value> (or "100 (default)")
- Indentation: <value> (or "4 spaces (default)")
- Layout system: <value> (or "NSLayoutConstraint (default)") *(UIKit only)*
- Callback style: <value> (or "delegate (default)")
- ViewModel binding: <value> (or "closure (default)")
- Subview lifecycle: <value> (or "lazy (default)") *(UIKit only)*
- Swift version: <value> (source) (or "not detected — safe baseline 5.10+")
- Deployment target: iOS <value>, macOS <value>, … (or "not detected — safe baseline iOS 17")
- [any other Style keys found]

## Tooling Paths
- SwiftLint config: <absolute path> (or "not specified")
- swift-format config: <absolute path> (or "not specified")
- [any other Tooling keys found]

## Codebase Pointers
- <key>: <value> (or "not specified" if section absent)

## Project Conventions
<verbatim prose from ### Conventions, or "(none specified)">

## Discovery Notes
- Searched from: <CWD>
- Stopped at: <git root path> (or "HOME" if no .git found)
- Files read: <list of absolute paths actually found>
- AGENTS.md context: <"found and parsed" / "found but no Swift Project Context section" / "not found">
- CLAUDE.md context: <"found and parsed" / "found but no Swift Project Context section" / "not found">
- Swift version source: <"Package.swift (line N)" / "project.yml (XcodeGen) at <path>" / "project.pbxproj at <path>" / ".swift-version" / "context file (overrides Package.swift X.Y)" / "not detected">
- Deployment target source: <"Package.swift platforms array" / "project.yml (XcodeGen) at <path>" / "project.pbxproj (IPHONEOS_DEPLOYMENT_TARGET)" / "context file" / "not detected">
- [any merge decisions, multi-target deployment-target conflicts, or fallback flags]
```

For **Tooling Paths**, resolve paths to absolute by joining with the directory containing the context file that declared the path. Preserve already absolute paths unchanged.

## Fallback

When no `## Swift Project Context` section is found in any discovered context file (or no supported context file exists in the walk):

1. Return the standard report with generic defaults, auto-discovered Swift/deployment values if available, and `not specified` for missing paths.
2. In `## Discovery Notes`, explain what was searched and what was missing.
3. Put a notice at the top of the report. Which one depends on whether a context file exists.

**A context file exists but has no section** — the project documents its conventions some other way, and the defaults may contradict them (a default `delegate` callback style against a written "use closures" rule). This is the case to take seriously:

```
Warning: <file> has no `## Swift Project Context` section - the values below are generic defaults, not this project's.
Read that file and follow its conventions wherever they differ from these defaults (callback style, type prefix, formatter, design system).
Add a `## Swift Project Context` section to make them machine-readable; see `references/section-format.md`.
```

Then actually read that file before any code is written, and treat its rules as overriding the defaults.

**No context file at all**:

```
Warning: No project Swift context found - using generic defaults.
Add a `## Swift Project Context` section to your project's AGENTS.md to customize. CLAUDE.md is also supported for compatibility.
See `references/section-format.md` for the canonical format.
```

## Canonical Format Reference

The full format specification (with all valid keys, syntax rules, and annotated examples) is in `references/section-format.md`. Read it when:
- A file contains a `## Swift Project Context` section with unusual or partial content you're unsure how to parse.
- A consumer skill asks you to validate or generate a `## Swift Project Context` block.

Real-world examples (99.co iOS, vanilla UIKit, SwiftUI-first) are in `references/examples.md`. Read them when asked to show what the section looks like for a given project type.
