# Swift Project Context

How the `swift-ios` skills discover and parse a project's Swift configuration from `AGENTS.md`, plus `CLAUDE.md` for compatibility with existing Claude projects. The resolver reads and reports; it does not generate code or enforce rules. `swift-ios:style` and `swift-ios:build-component` read it before applying any rule, as does any request for a project's Swift conventions ("what's the type prefix here?", "where's the design system?").

## Contents

- Run the resolver now
- Cross-Agent Contract
- Discovery Algorithm
- Auto-Discovery: Swift Version & Deployment Target
- Parsing
- Merging
- Output Format
- Fallback
- Canonical Format Reference

## Run the resolver now

This file does not give you the project's conventions; the report does. Before applying any rule, run:

```bash
python3 <swift-ios-dir>/scripts/resolve_project_context.py <project-root>
```

`<swift-ios-dir>` is the `swift-ios` plugin's root: from a skill, two levels above its `SKILL.md` (`<skill-dir>/../..`). `<project-root>` is the current working directory unless the user named another path. Use the printed report; callers read its `## Resolved Style`, `## Codebase Pointers`, and `## Project Conventions`. The script implements everything below; if it cannot run, follow the manual procedure here and produce the same report.

## Cross-Agent Contract

`AGENTS.md` is the canonical shared project context file for this marketplace; `CLAUDE.md` remains a compatibility input so existing Claude projects keep working. Any agent that can read files and run Python can run the bundled resolver or follow the manual procedure below.

## Discovery Algorithm

Walk up from the current working directory (CWD). At each level:

1. Look for `AGENTS.md` and `CLAUDE.md` (both names, case-sensitive).
2. **Stop** at a directory containing `.git/` (the git root) **or** at `$HOME`; never go above `$HOME`.
3. **Never read** `~/.claude/CLAUDE.md` or `~/.claude-personal/CLAUDE.md`: they are global Claude Code config, not project files.
4. Collect every `AGENTS.md` and `CLAUDE.md` found (usually only at the project root).

If the walk finds none, produce the fallback report (see Fallback section).

## Auto-Discovery: Swift Version & Deployment Target

`Swift version` and `Deployment target` gate version-specific recommendations (e.g., `@Observable` requires iOS 17+, Swift 6 strict concurrency requires the Swift 6 toolchain, `NavigationStack` replaces `NavigationView` in iOS 16+). Few projects set them in context files, so discover them from sources.

### Discovery sources (in priority order)

**Swift version** — first match wins:

1. **`Package.swift`** at the project root, first line: `// swift-tools-version:5.10` (or `// swift-tools-version: 5.10`), the most accurate signal for SPM-based projects.
2. **`project.yml`** (XcodeGen) — `SWIFT_VERSION: X.Y` under `settings`. XcodeGen generates the `.xcodeproj`, often uncommitted and possibly stale, so the spec wins over it. If values disagree, report the highest.
3. **`*.xcodeproj/project.pbxproj`** — extract `SWIFT_VERSION = X.Y;` lines (skip vendored/generated projects under `Pods/`, `Carthage/`, `.build/`, `DerivedData/`). If targets disagree, report the highest and note the disagreement in Discovery Notes.
4. **`.swift-version`** file at the project root — a single version number (used by swiftenv and some CI configs).
5. If nothing found → "not detected — recommendations will use Swift 5.10+ as the safe baseline (Swift 6 toolchain, language mode 5)".

**Deployment target** — first match wins per platform:

1. **`Package.swift`** `platforms:` array — e.g., `platforms: [.iOS(.v17), .macOS(.v14)]`. Extract iOS, macOS, watchOS, tvOS, visionOS as present.
2. **`project.yml`** (XcodeGen) — `options: deploymentTarget:` per platform, each target's `platform` with its `deploymentTarget`, and `IPHONEOS_DEPLOYMENT_TARGET`-style settings. Report the minimum per platform.
3. **`*.xcodeproj/project.pbxproj`** — extract `IPHONEOS_DEPLOYMENT_TARGET`, `MACOSX_DEPLOYMENT_TARGET`, `WATCHOS_DEPLOYMENT_TARGET`, `TVOS_DEPLOYMENT_TARGET`, `XROS_DEPLOYMENT_TARGET` settings (skip vendored/generated projects under `Pods/`, `Carthage/`, `.build/`, `DerivedData/` — a Pod's low floor must not override the app's). If targets disagree, report the **minimum** (the floor the project must support).
4. If nothing found → "not detected — recommendations will use iOS 17 as the safe baseline".

### Override precedence

A `Swift version` or `Deployment target` key in a discovered `## Swift Project Context` block **overrides** auto-discovery. This is the escape hatch for misleading source files (e.g., the Package.swift floor is iOS 13 for compatibility but production targets iOS 17). Always report the source in Discovery Notes:

- `Swift version: 6.0 (from context file, overrides Package.swift 5.10)`
- `Deployment target iOS: 17 (from Package.swift)`
- `Deployment target iOS: 16 (from project.pbxproj — Xcode project, IPHONEOS_DEPLOYMENT_TARGET)`

### Edge cases

- **Multi-platform projects**: report each platform's target separately under one heading.
- **Multi-target projects with different deployment targets**: report the minimum (the true floor) and note which target sets it.
- **Package.swift for tests only, app uses Xcode project**: prefer the Xcode project for deployment target; Package.swift's platforms may be artificially low.
- **No source files**: fall back to manual keys or the safe baseline.

## Parsing

In each discovered file, find the heading `## Swift Project Context` (exact, case-sensitive, `##` level); without it the file has no Swift project context. Under it, parse each `###`-level subsection by name:

| Subsection | Format | Contract |
|---|---|---|
| `### Style` | Key-value pairs (`- Key: Value`) | Parse as structured data; values are scalars |
| `### Tooling` | Key-value pairs with file paths | Paths are relative to the declaring context file unless absolute |
| `### Codebase` | Key-value pairs with paths plus optional symbol names | Paths are relative to the declaring context file unless absolute |
| `### Conventions` | Free-form prose (bullets or paragraphs) | Preserve verbatim; do not interpret |

Ignore content between `## Swift Project Context` and the first `###` subsection. Stop at the next `##`-level heading or end of file. All four subsections are optional (a file may have only `### Style` and `### Conventions`, for example).

## Merging

If both `AGENTS.md` and `CLAUDE.md` contain a `## Swift Project Context` section, merge them:

- **`### Style`**: `AGENTS.md` wins per key on conflict because it is the shared cross-agent contract. Include all keys from both files; mark values sourced only from `CLAUDE.md` with `(from CLAUDE.md compatibility)`.
- **`### Tooling`** and **`### Codebase`**: same rule, `AGENTS.md` wins on key collision.
- **`### Conventions`**: Concatenate prose from both files. `CLAUDE.md` content comes first, then `AGENTS.md`, so shared agent-neutral rules can refine earlier Claude-only notes.

For same-named files at different directory levels, process parent files first; the file nearest the starting path overrides their keys.

## Output Format

Always return exactly these five sections, even if some are empty:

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

For **Tooling Paths**, resolve each path to absolute against the directory of the context file that declared it; leave absolute paths unchanged.

## Fallback

When no discovered context file has a `## Swift Project Context` section (or the walk finds no supported context file):

1. Return the standard report with generic defaults, any auto-discovered Swift/deployment values, and `not specified` for missing paths.
2. In `## Discovery Notes`, say what was searched and what was missing.
3. Put a notice at the top of the report, depending on whether a context file exists.

**A context file exists but has no section**: the project documents its conventions elsewhere, so the defaults may contradict them (a default `delegate` callback style against a written "use closures" rule). Take this seriously:

```
Warning: <file> has no `## Swift Project Context` section - the values below are generic defaults, not this project's.
Read that file and follow its conventions wherever they differ from these defaults (callback style, type prefix, formatter, design system).
Add a `## Swift Project Context` section to make them machine-readable; see the swift-ios plugin's `references/project-context-format.md`.
```

Read that file before writing any code; its rules override the defaults.

**No context file at all**:

```
Warning: No project Swift context found - using generic defaults.
Add a `## Swift Project Context` section to your project's AGENTS.md to customize. CLAUDE.md is also supported for compatibility.
See the swift-ios plugin's `references/project-context-format.md` for the canonical format.
```

## Canonical Format Reference

The full format specification (valid keys, syntax rules, annotated examples) is in `project-context-format.md`. Read it when:
- A `## Swift Project Context` section has unusual or partial content you're unsure how to parse.
- A consumer skill asks you to validate or generate a `## Swift Project Context` block.

Real-world examples (a listings app, vanilla UIKit, SwiftUI-first) are in `project-context-examples.md`. Read them when asked to show what the section looks like for a given project type.
