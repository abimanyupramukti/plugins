# Appendices

## Appendix A: Sources of disagreement, recorded

This appendix preserves the conflict-resolution rationale so future maintainers know *why* a rule landed where it did.

| Topic | RMR | Google | Apple | Decision |
|---|---|---|---|---|
| Line length | 120 | 100 | — | **100** (user choice; tighter than RMR's existing convention) |
| Indentation | 4 spaces | 2 spaces | — | **4 spaces** (generic default; project context can override) |
| Type prefix | "no prefix by default with project exception" | no prefix (Swift-native) | no prefix in modern Swift | **Project-specific prefix when configured** (project context provides the value; disabled when not set) |
| Multi-line guard wrapping | each binding on own line at consistent indent | column-aligned to keyword | — | **Column-aligned to keyword** (user choice) |
| Permitted abbreviations | `url`, `id`, `html`, `api` | — | discouraged generally | **Expanded list** including networking, file formats, and team-conventional acronyms |
| Constants casing | `UpperCamelCase` (legacy) / `lowerCamelCase` (modern) | `lowerCamelCase` | `lowerCamelCase` | **`lowerCamelCase`** |
| `Void` return in `func` | "use `Void` not `()`" (silent on omission) | omit `-> Void` | — | **omit** (user choice; matches stdlib) |
| `Void` in closure types | `-> Void` | `-> Void` | — | **`-> Void`** (consensus) |
| Force operators (`!`, `try!`, `as!`) | forbidden | exceptions for IBOutlet, ObjC, tests, literal regex | — | **`@IBOutlet` only; tests use `#require` or `XCTUnwrap` and throwing test functions** (user choice; stricter than any source) |
| Switch case body | same line | next line | — | **hybrid: same-line for trivial, next-line for non-trivial** (user choice) |
| Multiple closures | last trails | none trail; all labeled | — | **Swift 5.3+ multiple-trailing** (user choice; modernizes both) |
| One variable per `let`/`var` | "shared context OK" | strict one-per | — | **strict one-per** (modern norm; matches `swift-format`) |
| Trailing commas in multi-line literals | — | required | — | **required** (cleaner diffs) |
| `for-where` | — | required | — | **required** |
| `public extension` | — | per-member | — | **per-member** (compiler-aligned) |
| `if let _ = value` for nil check | — | forbidden (use `value != nil`) | — | **forbidden** |
| `final` on classes | always required | — | — | **always required** (RMR's strict rule adopted) |
| MARK ordering | specific list | "use MARKs" | — | **RMR's specific list** (gives unambiguous guidance) |
| `[weak self]` discipline | required in every escaping closure | — | — | **required** (RMR's rule adopted) |
| Default to `struct` vs `class` | default `struct` | — | — | **default `struct`** (RMR's rule adopted) |
| Swift Testing test names | — | `lowerCamelCase` | sentence-case raw identifier for multi-word names | **Apple's** — raw identifier for multi-word `@Test` names only; everything else stays `lowerCamelCase` (user choice) |
| Numeric literals | — | — | inline in examples | **`private enum Constant`; only `0` and `1` inline** (user choice), except font sizes (text styles or design-system fonts) and bar/home-indicator offsets (safe area), which Apple says shouldn't be fixed numbers |
| SwiftUI view extraction | — | — | a `View` struct per distinct section, never computed `some View` properties | **Apple's** (user choice) — see `component-architecture` `swiftui-patterns.md` |

## Appendix B: Intentionally-out-of-scope

These rules from the source guides are deliberately not adopted because they're project-organization concerns, not style:

- **RMR's Xcode Organization field** (`Redmadrobot`) — replace with your team's Xcode Organization value.
- **RMR's Bundle Identifier format** (`com.redmadrobot.ProjectName`) — replace with your team's reverse-DNS prefix.
- **File-system layout, target structure, dependency-management choices, CI configuration** — separate concerns from code style.

If you need project-organization rules, document them in a separate `PROJECT.md` or `CONTRIBUTING.md` so style and project-policy concerns stay decoupled.

## Appendix C: References

- [Swift API Design Guidelines](https://www.swift.org/documentation/api-design-guidelines/) — Apple
- [Google Swift Style Guide](https://google.github.io/swift/) — Google
- [RMR Swift Style Guide](https://github.com/RedMadRobot/RMR-swift-style-guide) — RedMadRobot
- [SwiftLint](https://github.com/realm/SwiftLint)
- [swift-format](https://github.com/apple/swift-format)
