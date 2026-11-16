---
name: style
description: >-
  Use when writing, reviewing, or refactoring any Swift code — new files, a
  PR, diff or file reviewed for style ("review this for style", "does this
  follow our Swift style?"), naming, formatting, choosing between
  class/struct, deciding on [weak self], force-unwrap/force-cast questions,
  configuring SwiftLint/swift-format, or asking what a project's Swift
  conventions are (type prefix, design system, Swift version, deployment
  target) — including when the user asks "how should I name/organize/format
  X" without naming the style guide.
---

# Swift Style

## Before applying any rule

**Read the project context first:** run `python3 <this-skill-dir>/../../scripts/resolve_project_context.py <project-root>` as `../../references/project-context.md` §Run the resolver now describes, and use its report to fill in project-specific values referenced throughout the topic files. Asked only what a project's Swift conventions are? Answer with that report and write no code. Three values are overridable by the project — everything else is non-negotiable correctness, applied uniformly.

**Overridable defaults** (substituted from the project-context report when set):

| Placeholder | Default | Project context key | Rationale |
|---|---|---|---|
| `<PREFIX>` | *(none — prefix enforcement disabled)* | `Type prefix` in `### Style` | Prefix enforcement requires a project-established convention; without one, the rule is meaningless |
| `<LINE_LENGTH>` | `100` (§4.2) | `Line length` in `### Style` | Matches Google Swift Style Guide; tighter than RMR's 120 but widely adopted |
| `<INDENT>` | `4 spaces` (§4.1) | `Indentation` in `### Style` | Apple's convention; matches UIKit/SwiftUI framework source |

Everything else applies to every Swift project regardless of project context.

If the project-context report opens with a warning, prepend it to your response. When it says a context file has no `## Swift Project Context` section, read that file and follow its conventions over the defaults above; only when no context file exists do the defaults apply as-is. The warning wording is owned by `../../references/project-context.md`; edit it there.

---

## Writing or editing Swift

The guide has about 130 rules — more than anyone holds in mind while writing. So it splits them by who checks them:

1. **While writing, apply the rules below.** They are the ones generated Swift most often breaks and a linter cannot fully check. Open a reference file only when a case is not covered here or you are unsure how a rule applies.
2. **After writing, run the linter** on every file you created or changed, and fix what it reports. It enforces the mechanical rules so you do not have to track them — formatting and line length with any linter, plus force operators, `final`, abbreviations, and emoji with this skill's bundled SwiftLint config.

### Rules to apply while writing

1. **`[weak self]` in every escaping closure** — UIAction handlers, `sink`, completion handlers, dispatch blocks, stored `on…` callbacks, and `Task` inside a class. Non-escaping closures (`map`, `forEach`, a lazy subview's initializer) don't need it. §12.2–12.3
2. **Most restrictive access that works** — subviews, helpers, and internal state are `private`; expose only display inputs and event callbacks. §9.1
3. **`struct` by default; `final class`** only when you need reference semantics or subclass a framework type. §8.1–8.2
4. **No `!`, `try!`, or `as!`** — except `@IBOutlet`; tests use `try #require` (Swift Testing) or `try XCTUnwrap` (XCTest). §6.1
5. **Numbers go in the type's `private enum Constant`** with semantic names — spacing, sizes, radii, durations, line counts. Only `0` and `1` stay inline. This includes SwiftUI modifier arguments: `VStack(spacing: Constant.rowSpacing)`, not `VStack(spacing: 16)`. Two kinds of number don't get a name, because they shouldn't be fixed numbers at all: a font size becomes a text style (`.body`, `.headline`) or the design-system font, and a status-bar, navigation-bar, tab-bar, or home-indicator offset (`20`, `44`, `64`, `88`, `34`, `49`, `83`) becomes a constraint to the safe area. §5.7
6. **MARK sections in this order**, skipping empty ones: Types, Constants, Subviews, Public Callbacks, Public Properties, Private Properties, Initializers, `<Superclass>`, Public Methods, IBAction, Private Methods. §3.4
7. **Each protocol conformance in its own extension** with a matching `// MARK: - <Protocol>` — not on the type declaration. §3.6
8. **`@MainActor` on the type** for ViewModels, view controllers, and coordinators; on the method for UI updates from async code. §13.1–13.2
9. **Exhaustive `switch` over enums** — list every case, no `default:`, so a new case is a compile error. `default:` is fine when the input isn't enumerable (`Int`, `String`) or when many cases share one fallback. §11.4
10. **`guard` for early exits** — keep the happy path unindented. §11.1–11.2
11. **Names read clearly at the call site** — `<PREFIX>` on types, booleans as assertions (`isEnabled`, `hasUnread`), no abbreviations (`button`, not `btn`). §2.3, §2.5, §2.12–2.13
12. **`Optional` for absence** — never `-1`, `Int.max`, or `""` to mean "not found" or "no value". §15.2
13. **`let` unless the value is mutated.** §5.2
14. **No dead or commented-out code, and no comments that describe code — doc comments included.** Names, structure and types carry the meaning, including the reason behind a non-obvious step. Only tool directives stay (`// MARK:`, `// swiftlint:`, a `// TODO:` or `// FIXME:` with a reason); a workaround for an external bug is a `// FIXME:` that names the bug (§15.1). A migration TODO that says why, what replaces it, and any threading concern isn't dead code, and neither is a deprecated wrapper that forwards to its replacement. §3.10, F.3

### Run the linter after writing

Use the project's own tool when it has one. Check `Tooling Paths` in the project-context report:

| The project has | Run on the files you created or changed |
|---|---|
| A SwiftLint config | `swiftlint lint --config <that path> <files>` |
| A swift-format config, and no SwiftLint config | `swift-format lint --configuration <that path> <files>` |
| Neither | `swiftlint lint --config <this-skill-dir>/assets/.swiftlint.yml <files>` |

Don't add this skill's bundled SwiftLint config to a project that lints with swift-format: its rules aren't the team's, so it reports problems nobody enforces. `<this-skill-dir>` is the directory containing this `SKILL.md` (Claude Code shows it as the skill's base directory).

**Always pass the config.** Without `--config` / `--configuration` both tools fall back to their default rules — a clean result from a run without it proves nothing.

Fix every violation on lines you wrote or changed, and run it again until those lines are clean. Leave violations that were already in the file on lines you didn't touch — fixing them turns a focused change into a reformat that reviewers can't read. End your response with the command you ran and its final result. If the tool is not installed, say so in your response and skip this step — do not install tools without asking.

## Reviewing a change

Checking one rule at a time against a finite diff is more reliable than holding ~130 rules in mind. Follow `references/review.md`: pick the mode (after writing: review, fix every `FAIL`, review again, stop after two passes; standalone: report only), run the lint step first, then go through its checklist for every changed file and end with its summary.

## Looking up a rule

The `references/` files are the source of truth; the list above summarizes them.

- **Auditing a rule family in depth**: read the references for every rule family the change touches — for broad audits, all of them. See [Standard reference sets](#standard-reference-sets).
- **Quick rule lookup**: use the [Topic index](#topic-index) to jump to the right reference file.
- **Resolving a code-review disagreement** → see `references/appendix.md` Appendix A. It records every contested rule and why it landed where it did.
- **New contributor onboarding** → read Foundations below, then skim the naming and whitespace references. Load the rest when applying those rule families.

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

Write code that explains itself through naming, structure, and types, with no descriptive or doc comments. When you feel the urge to explain *what* the code does, change the code: a better name, an extracted function or constant whose name states the constraint, or a type that makes the wrong use impossible. Comments drift from the code they describe; names are checked by the compiler at every call site. A reason goes into a name too (§15.1).

### F.4 Code must compile without warnings

Warnings are errors held back by a deadline. Either fix the underlying issue or, if a deprecation is genuinely unavoidable, isolate it behind a well-named wrapper, with a `// FIXME:` that says what removes it.

One kind of warning is intended: when a migration keeps an old method as an `@available(*, deprecated, message:)` wrapper that forwards to its replacement, every caller not yet migrated gets a warning that points it at the new API. Migrate the callers that are in scope; don't delete the wrapper or suppress the warning for the rest.

Soft-deprecated SwiftUI APIs (`NavigationView`, `cornerRadius(_:)`, `navigationBarTitle(_:)`, `alert(isPresented:content:)`, and others Apple marks with a placeholder deprecation version) produce **no** warning, so this foundation can't catch them. Don't write them in new code.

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

Use these as loading bundles when reviewing Swift, or when a case you are writing is not covered by [Rules to apply while writing](#rules-to-apply-while-writing):

| Work type | Read before applying |
|---|---|
| New Swift file, component, screen, cell, or broad rewrite | `01a-naming-usage.md`, `01b-naming-declarations.md`, `02-organization.md`, `03a-whitespace-and-declarations.md`, `04a-types.md`, `04b-optionals.md`, `06-access-and-functions.md`, `08-memory-and-concurrency.md` |
| Control flow, collections, switches, closures, or literals | Add `03b-statements.md`, `03c-literals-and-attributes.md` and `07-control-flow.md` |
| New or changed stored/computed properties, classes, structs, enums | Add `05-properties-classes-enums.md` |
| Documentation, error modeling, optional-vs-sentinel choices | Add `09-documentation-and-practices.md` |
| UIKit-specific APIs, IBOutlets/IBActions, lint or format tooling | Add `10-uikit-and-tooling.md` |
| PR review | `references/review.md`; it opens a reference when a case is ambiguous |

---

## Topic index

Each reference file is a complete chapter. Cross-references within the guide use section numbers (e.g., §4.14) — search for those to jump directly.

| File | Sections covered |
|---|---|
| `references/01a-naming-usage.md` | **§2.1–2.9 Naming** — case conventions, language, clear and fluent usage, booleans, mutating/nonmutating pairs, factory methods, protocol naming, generics |
| `references/01b-naming-declarations.md` | **§2.10–2.17 Naming** — delegate methods, argument labels, project-specific type prefix (`<PREFIX>*`), abbreviations, optional names, static/class properties, nested types, closure parameters |
| `references/02-organization.md` | **§3 File & Code Organization** — file names, encoding, imports, MARK ordering, property ordering, macro-annotated properties, protocol conformance, vertical whitespace, overloaded declarations, dead code |
| `references/03a-whitespace-and-declarations.md` | **§4.1–4.10 Formatting** — indentation (4 spaces), line length (100), braces, semicolons, colons, whitespace, alignment, parentheses, multi-line function declarations and conformance lists |
| `references/03b-statements.md` | **§4.11–4.17 Formatting** — multi-line collections, switch, enum cases, multi-line `guard`/`if let`, empty bodies, closures, trailing closures |
| `references/03c-literals-and-attributes.md` | **§4.18–4.21 Formatting** — multi-line strings, string content, numeric literals, attributes, no emoji |
| `references/04a-types.md` | **§5 Types & Type Inference** — native types, `let`/`var`, type inference, numeric coercion, syntactic sugar, `Void`, namespaced constants |
| `references/04b-optionals.md` | **§6 Optionals** — force operators, IUOs, nil checks, optional binding, lazy initialization |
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
| Naming a new type, function, or property | `references/01a-naming-usage.md` (§2.1–2.9), `references/01b-naming-declarations.md` (§2.10–2.17) |
| Organizing code inside a type (MARK sections, property order) | `references/02-organization.md` §3.4–3.6 |
| Ordering `@Published`/`@State`/`@Binding` properties in SwiftUI ViewModels | `references/02-organization.md` §3.5.1 |
| Wrapping a long signature or call | `references/03a-whitespace-and-declarations.md` §4.10 |
| Choosing between `class` and `struct` | `references/05-properties-classes-enums.md` §8.1 |
| Deciding whether to add `[weak self]` to a closure | `references/08-memory-and-concurrency.md` §12.2–12.3 |
| Force-unwrapping or force-casting | `references/04b-optionals.md` §6.1 |
| Setting up a switch statement | `references/03b-statements.md` §4.12 |
| Reviewing an existing doc comment (new code adds none) | `references/09-documentation-and-practices.md` §14 |
| Configuring SwiftLint or swift-format | `references/10-uikit-and-tooling.md` §17 |
| Reviewing a PR | `references/review.md` |

---

## Bundled tooling configs

When the user needs to configure SwiftLint or swift-format for a project (not for a code review), read or copy the relevant asset:

- `assets/.swiftlint.yml` — fully commented SwiftLint config; references guide §-numbers inline. Generic starter template — copy to your project and customize.
- `assets/.swift-format` — JSON swift-format config with `lineLength: 100`, 4-space indent, and inline rationale comments. Generic starter template — copy to your project and customize.

Only surface these when the user is configuring tooling — do not paste config contents during a code review. If the project-context report lists existing tooling paths, inspect those project-local configs first and patch them instead of replacing them with the generic assets.

---

## Sibling skill

For creating new UIKit/SwiftUI components (views, screens, cells), use the `swift-ios:build-component` skill — it handles architecture, design-to-code translation, and component generation. This skill (`swift-ios:style`) handles style only: writing, reviewing, and tooling.

## When a framework skill also applies

A SwiftUI or UIKit framework skill, if one is installed, may load alongside this one. They decide *which API* to call and *how it behaves* — correctness, availability, deprecations, performance. This skill decides *how the code is written* — naming, MARK order, `Constant`, access control, `[weak self]`. When the two seem to disagree, apply the framework skill's API choice and write it in this skill's style.
