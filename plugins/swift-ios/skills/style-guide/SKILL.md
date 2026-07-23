---
name: style-guide
description: >-
  Use when writing, reviewing, or refactoring any Swift code — including new
  files, PR review, naming questions, formatting fixes, and any Swift-language
  design choice. Always invoke this skill before touching Swift files, when the
  user mentions Swift code quality, style, or conventions, or asks "how should I
  name/organize/format X" even when they don't explicitly ask for the style
  guide. Also invoke when reviewing Swift PRs, writing doc comments, choosing
  between class/struct, deciding on [weak self], or configuring
  SwiftLint/swift-format. Enforces a Swift Style Guide synthesized from Apple's
  Swift API Design Guidelines, the Google Swift Style Guide, and the RedMadRobot
  Swift Style Guide — adapted to project-specific values discovered via
  swift-ios:project-context. Works across agents: if direct skill chaining is
  unavailable, read the referenced sibling SKILL.md files and follow them inline.
---

# Swift Style Guide

## Before applying any rule

**Invoke `swift-ios:project-context` first.** Use its output to fill in project-specific values referenced throughout the topic files. If your agent cannot invoke that skill directly, read `../project-context/SKILL.md` and run its resolver or follow it inline. Three values are overridable by the project — everything else is non-negotiable correctness, applied uniformly.

**Overridable defaults** (substituted by `swift-ios:project-context` when set):

| Placeholder | Default | Project context key | Rationale |
|---|---|---|---|
| `<PREFIX>` | *(none — prefix enforcement disabled)* | `Type prefix` in `### Style` | Prefix enforcement requires a project-established convention; without one, the rule is meaningless |
| `<LINE_LENGTH>` | `100` (§4.2) | `Line length` in `### Style` | Matches Google Swift Style Guide; tighter than RMR's 120 but widely adopted |
| `<INDENT>` | `4 spaces` (§4.1) | `Indentation` in `### Style` | Apple's convention; matches UIKit/SwiftUI framework source |

**Non-overridable baselines** (apply to every Swift project regardless of project context, sourced from Apple/Google/RMR):

- **Case conventions** (§2.1): `UpperCamelCase` for types, `lowerCamelCase` for everything else
- **US English** (§2.2)
- **Clarity at call site** (F.1–F.2)
- **K&R brace style** (§4.3)
- **No semicolons** (§4.4)
- **Force operator rules** (§6.1): `!`, `try!`, `as!` — restricted to `@IBOutlet` only; tests use `XCTUnwrap`
- **`[weak self]` discipline** (§12.2): required in all escaping closures
- **Default to `struct`** (§8.1)
- **`final` on classes** (§8.2)
- **No emoji in source** (§4.21)

If `swift-ios:project-context` reports no project context found, use the defaults above and prepend your response with:

> Warning: No project Swift context found - using generic defaults. Add a `## Swift Project Context` section to your project's AGENTS.md to customize. CLAUDE.md is also supported for compatibility.

---

This skill uses **progressive disclosure with a hard application contract**. `SKILL.md` is the high-level router: use the Foundations and navigation tables below to identify which rule families apply. The `references/` files are the source of truth for applying those rules.

- **Before generating, editing, or reviewing Swift for a rule family**, read the matching reference file from the [Topic index](#topic-index). Do not apply a rule category from the top-level summary alone.
- **For new Swift files or broad Swift rewrites**, use the [Standard reference sets](#standard-reference-sets) before writing code.
- **For narrow edits**, load only the references tied to the changed rule families, then apply those detailed rules.
- **Quick rule lookup**: use the [Topic index](#topic-index) to jump to the right reference file.
- **Resolving a code-review disagreement** → see `references/appendix.md` Appendix A. It records every contested rule and why it landed where it did.
- **New contributor onboarding** → read Foundations below, then skim `references/01-naming.md` and `references/03a-whitespace-and-declarations.md`. Load the rest when applying those rule families.

---

## Foundations

These principles override every specific rule in the reference files. When a rule conflicts with a foundation, the foundation wins.

### F.1 Clarity at the point of use

Optimize for clarity at the *call site*, not the declaration site. A declaration is written once but read and used many times.

```swift
// ✅ — clear at call site
employees.remove(at: position)

// ❌ — ambiguous: removing the index, or the value at that index?
employees.remove(position)
```

### F.2 Clarity over brevity

Concise code is a side-effect of careful design, not a goal. Never sacrifice readability for fewer characters.

### F.3 Descriptive code over documentation

Write code that explains itself through naming, structure, and types. A doc comment is the last resort — add one only when the name and signature alone cannot convey a constraint, side effect, or non-obvious behavior. If you feel the urge to write a doc comment, first ask whether a better name or clearer structure would make it unnecessary.

### F.4 Code must compile without warnings

Warnings are errors held back by a deadline. Either fix the underlying issue or, if a deprecation is genuinely unavoidable, isolate and comment it.

### F.5 Fail at compile time, not runtime

Prefer compile-time-checked constructs over string-based ones. Use `#selector(method)` over `Selector("method")`. Use `#keyPath(Person.name)` over string key paths. Use exhaustive `switch` over `default:` so adding a new enum case forces a compile error.

```swift
// ✅
button.addTarget(self, action: #selector(refreshTapped), for: .touchUpInside)

// ❌ — silently breaks if refreshTapped is renamed
button.addTarget(self, action: Selector("refreshTapped"), for: .touchUpInside)
```

---

## Standard reference sets

Use these as loading bundles before applying style rules:

| Work type | Read before applying |
|---|---|
| New Swift file, component, screen, cell, or broad rewrite | `01-naming.md`, `02-organization.md`, `03a-whitespace-and-declarations.md`, `04-types-and-optionals.md`, `06-access-and-functions.md`, `08-memory-and-concurrency.md` |
| Control flow, collections, switches, closures, or literals | Add `03b-statements-and-literals.md` and `07-control-flow.md` |
| New or changed stored/computed properties, classes, structs, enums | Add `05-properties-classes-enums.md` |
| Documentation, error modeling, optional-vs-sentinel choices | Add `09-documentation-and-practices.md` |
| UIKit-specific APIs, IBOutlets/IBActions, lint or format tooling | Add `10-uikit-and-tooling.md` |
| PR review | Read all files relevant to changed rule families; for broad Swift reviews, read all reference files |

---

## Topic index

Each reference file is a complete chapter. Cross-references within the guide use section numbers (e.g., §4.14) — search for those to jump directly.

| File | Sections covered |
|---|---|
| `references/01-naming.md` | **§2 Naming** — case conventions, language, fluent usage, booleans, mutating/nonmutating pairs, factory methods, protocol naming, generics, delegate methods, argument labels, project-specific type prefix (`<PREFIX>*`), abbreviations, optional names, static/class properties, nested types, closure parameters |
| `references/02-organization.md` | **§3 File & Code Organization** — file names, encoding, imports, MARK ordering, property ordering, macro-annotated properties, protocol conformance, vertical whitespace, overloaded declarations, dead code |
| `references/03a-whitespace-and-declarations.md` | **§4.1–4.10 Formatting** — indentation (4 spaces), line length (100), braces, semicolons, colons, whitespace, alignment, parentheses, multi-line function declarations and conformance lists |
| `references/03b-statements-and-literals.md` | **§4.11–4.21 Formatting** — multi-line collections, switch, enum cases, multi-line `guard`/`if let`, closures, trailing closures, multi-line strings, numeric literals, attributes, no emoji |
| `references/04-types-and-optionals.md` | **§5 Types & Type Inference**, **§6 Optionals** — native types, `let`/`var`, type inference, numeric coercion, syntactic sugar, `Void`, namespaced constants, force operators, IUOs, nil checks, optional binding, lazy initialization |
| `references/05-properties-classes-enums.md` | **§7 Properties**, **§8 Classes, Structs, Enums** — read-only computed properties, computed-vs-method, struct vs class default, `final`, memberwise init, init naming, nesting, pattern matching, custom operators, trapping arithmetic |
| `references/06-access-and-functions.md` | **§9 Access Control**, **§10 Functions, Methods & Closures** — restrictive access, `public extension`, modifier order, methods over free functions, default parameters, `#fileID`, closure summary |
| `references/07-control-flow.md` | **§11 Control Flow** — golden path, `guard` else exit, `defer` cleanup, exhaustive switch, ternary, `for-in`, `for-where`, `fallthrough` |
| `references/08-memory-and-concurrency.md` | **§12 Memory Management & `self`**, **§13 Concurrency** — `self` omission, `[weak self]` discipline, `weak` vs `unowned`, lazy properties, `@MainActor` |
| `references/09-documentation-and-practices.md` | **§14 Documentation Comments**, **§15 Programming Practices** — `///` format, summary, markup tags, Optional vs sentinel, error types, `try!`/`as!`, reference cycles |
| `references/10-uikit-and-tooling.md` | **§16 UIKit & Apple Platform**, **§17 Tooling** — modern UIButton, IBOutlet/IBAction, SwiftLint config, swift-format config, Xcode page guide at col 100, pre-commit hook |
| `references/appendix.md` | **Appendices A, B, C** — conflict-resolution rationale, intentionally-out-of-scope rules, source guide links |

---

## Quick navigation by problem

| If you're … | Read |
|---|---|
| Naming a new type, function, or property | `references/01-naming.md` |
| Organizing code inside a type (MARK sections, property order) | `references/02-organization.md` §3.4–3.6 |
| Ordering `@Published`/`@State`/`@Binding` properties in SwiftUI ViewModels | `references/02-organization.md` §3.5.1 |
| Wrapping a long signature or call | `references/03a-whitespace-and-declarations.md` §4.10 |
| Choosing between `class` and `struct` | `references/05-properties-classes-enums.md` §8.1 |
| Deciding whether to add `[weak self]` to a closure | `references/08-memory-and-concurrency.md` §12.2–12.3 |
| Force-unwrapping or force-casting | `references/04-types-and-optionals.md` §6.1 |
| Setting up a switch statement | `references/03b-statements-and-literals.md` §4.12 |
| Writing a doc comment | `references/09-documentation-and-practices.md` §14 |
| Configuring SwiftLint or swift-format | `references/10-uikit-and-tooling.md` §17 |
| Reviewing a PR | All files; key red-flag rules: §6.1 (force ops), §9.4 (visibility refactors), §12.2 (`[weak self]`) |

---

## Bundled tooling configs

When the user needs to configure SwiftLint or swift-format for a project (not for a code review), read or copy the relevant asset:

- `assets/.swiftlint.yml` — fully commented SwiftLint config; references guide §-numbers inline. Generic starter template — copy to your project and customize.
- `assets/.swift-format` — JSON swift-format config with `lineLength: 100`, 4-space indent, and inline rationale comments. Generic starter template — copy to your project and customize.

Only surface these when the user is configuring tooling — do not paste config contents during a code review. If `swift-ios:project-context` reports existing tooling paths, inspect those project-local configs first and patch them instead of replacing them with the generic assets.

---

## Sibling skill

For creating new UIKit/SwiftUI components (views, screens, cells), use the `swift-ios:component-builder` skill — it handles architecture, design-to-code translation, and component generation. This skill (`swift-ios:style-guide`) handles style enforcement only.
