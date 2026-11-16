# Swift Project Context — Canonical Format Specification

This file defines the authoritative format for the `## Swift Project Context` section that project owners add to a supported project context file. Prefer `AGENTS.md` for shared cross-agent context. `CLAUDE.md` is supported for compatibility with existing Claude projects. The `swift-ios:project-context` skill uses this spec to parse, validate, and generate context blocks.

---

## Contents

- Placement in Context Files
- `### Style`
- `### Tooling`
- `### Codebase`
- `### Conventions`
- Syntax Rules
- Minimal Example
- Full Example (reference)

## Placement in Context Files

Add the section at any location in `AGENTS.md` unless you are maintaining a Claude-only legacy project. The heading must be exactly `## Swift Project Context` (two hashes, exact casing). The section ends at the next `##`-level heading or end of file.

```markdown
## Swift Project Context

### Style
...

### Tooling
...

### Codebase
...

### Conventions
...
```

All four subsections are optional — include only the ones that differ from the generic defaults.

When both `AGENTS.md` and `CLAUDE.md` exist, `AGENTS.md` wins for duplicate structured keys. Use `CLAUDE.md` only as a compatibility source; migrate shared rules into `AGENTS.md`.

---

## `### Style`

**Purpose**: Declarative style values that override the generic defaults in the style guide.

**Format**: Markdown bullet list, one key-value pair per line:

```markdown
### Style
- Type prefix: `NN`
- Line length: 100
- Indentation: 4 spaces
```

**Valid keys** (all optional):

| Key | Value format | Generic default | Consumed by |
|---|---|---|---|
| `Type prefix` | Backtick-wrapped string, e.g. `` `NN` `` | (none — prefix enforcement disabled) | `swift-ios:style-guide` |
| `Line length` | Integer, e.g. `100` | `100` | `swift-ios:style-guide` |
| `Indentation` | `4 spaces`, `2 spaces`, or `1 tab` | `4 spaces` | `swift-ios:style-guide` |
| `Layout system` | `SnapKit`, `NSLayoutConstraint`, `Auto-Layout DSL`, or free text | `NSLayoutConstraint` | `swift-ios:component-architecture` |
| `Callback style` | `closure`, `delegate`, or `combine` | `delegate` | `swift-ios:component-architecture` |
| `ViewModel binding` | `closure`, `@Published`, `@Observable`, or `Rx` | `closure` | `swift-ios:component-architecture` |
| `Subview lifecycle` | `lazy` or `init-time` | `lazy` | `swift-ios:component-architecture` |
| `Swift version` | Version number, e.g. `5.10` or `6.0` | auto-discovered from `Package.swift` / `*.pbxproj` / `.swift-version` | `swift-ios:component-architecture`, `swift-ios:component-builder` (gate version-specific recommendations) |
| `Deployment target` | Per-platform, e.g. `iOS 17, macOS 14` | auto-discovered from `Package.swift` `platforms:` / `*.pbxproj` deployment-target settings | `swift-ios:component-architecture`, `swift-ios:component-builder` (gate `@Observable`, `NavigationStack`, etc.) |

Additional project-specific keys are allowed and will be surfaced verbatim in the context report.

**Note on `Swift version` and `Deployment target`**: These two keys are normally auto-discovered from source files (`Package.swift`, `*.pbxproj`, `.swift-version`). Add them to a context file only when you need to **override** the auto-discovered value — typical reason: the Package.swift floor is artificially low for SPM compatibility but production targets a higher version. When present, the manual value wins; the skill reports both the resolved value and the source in Discovery Notes.

---

## `### Tooling`

**Purpose**: File paths to project-local SwiftLint and swift-format configs, relative to the directory containing the context file.

**Format**: Markdown bullet list, one key-value pair per line:

```markdown
### Tooling
- SwiftLint config: `tools/.swiftlint.yml`
- swift-format config: `tools/.swift-format`
```

**Valid keys** (all optional):

| Key | Value format |
|---|---|
| `SwiftLint config` | Relative path (backtick-wrapped recommended) |
| `swift-format config` | Relative path (backtick-wrapped recommended) |

The `swift-ios:project-context` skill resolves these to absolute paths when reporting.

---

## `### Codebase`

**Purpose**: Pointers to key codebase locations — base classes, design system, helpers, assets — so Swift skills know where to look without scanning the full repo.

**Format**: Markdown bullet list. Each entry is a key-value pair. Values may include both a Swift symbol name and a path, separated by ` at `:

```markdown
### Codebase
- Base view controller: `NNBaseViewController` at `Modules/Core/`
- Base view model: `NNBaseViewModel` at `Modules/Core/`
- Design system colors: `Modules/DesignSystem/Sources/Colors.swift`
- Design system components: `Modules/DesignSystem/Sources/Components/`
- Helpers / extensions: `Common/Extensions/`
- Asset catalog: `Resources/Assets.xcassets`
```

**Common keys** (all optional — use any key name that fits the project):

| Key | Typical value |
|---|---|
| `Base view controller` | Symbol ` at ` path |
| `Base view model` | Symbol ` at ` path |
| `Design system colors` | Path to file or directory |
| `Design system components` | Path to directory |
| `Helpers / extensions` | Path to directory |
| `Asset catalog` | Path to `.xcassets` bundle |
| `Localization strings` | Path to `.strings` or `.xcstrings` |
| `Network layer` | Symbol ` at ` path |

Paths are relative to the directory containing the context file.

---

## `### Conventions`

**Purpose**: Free-form prose rules that don't fit a structured format. Consumer skills use these verbatim — they are the project's "law of the land."

**Format**: Bullet list or plain prose. Keep each point self-contained.

```markdown
### Conventions
- All view controllers inherit from `NNBaseViewController`.
- Network calls go through `NNNetworkService` — never URLSession directly.
- Use `NNDesignSystem.Colors` instead of UIColor literals.
- Use `NNStrings` for user-facing text (localization).
- `@MainActor` is implied for all `UIViewController` subclasses — no need to annotate each method.
```

---

## Syntax Rules

1. **Heading level**: `## Swift Project Context` is a `##` heading. Subsections are `###`. Never use `####` inside a subsection — it will be ignored by the parser.
2. **Key names**: Keys in `### Style`, `### Tooling`, and `### Codebase` are matched case-insensitively by the parser (e.g., `Type Prefix:` and `type prefix:` are equivalent).
3. **Backtick wrapping**: Recommended for symbol names and file paths (prevents markdown rendering issues), but the parser strips backticks when extracting values.
4. **Trailing content**: Content between `## Swift Project Context` and the first `###` heading is ignored by the parser.
5. **Missing subsections**: Absent subsections are reported as "not specified" — they do not fall back to values from other subsections.
6. **Ordering**: Subsections may appear in any order.

---

## Minimal Example

A project that only needs to declare its type prefix and base class:

```markdown
## Swift Project Context

### Style
- Type prefix: `ZZ`

### Codebase
- Base view controller: `ZZBaseViewController` at `Core/`
```

---

## Full Example (reference)

See `examples.md` for three annotated real-world examples: 99.co iOS (full context), vanilla UIKit (minimal), and SwiftUI-first.
