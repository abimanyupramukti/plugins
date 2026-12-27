# Component Codegen Workflow

Read this after the component spec is ready and before writing UIKit or SwiftUI code.

## Mandatory Context Chain

`SKILL.md` step 4 sets the order. What to take from each step:

1. The project's conventions (`../../../references/project-conventions.md`)
   - Take the written rules, type prefix, line length, indentation, layout system, callback style, view model binding, subview lifecycle, Swift version, and deployment target.
   - Find the design-system colors and fonts, assets, base classes, helpers, and localization.
2. `architecture.md` (this skill's architecture guidance)
   - Resolve component anatomy, communication, binding, layout, and SwiftUI deployment-target gates.
   - Surface conflicts before generating code.
3. `swift-ios:style`
   - Apply its "Rules to apply while writing" to every file you write; open a reference file only for a case the list does not cover.
   - After writing, run its linter step on the files you created or changed (this skill's `SKILL.md`, step 6).

For agents without direct skill invocation, treat `swift-ios:style` as a pointer to `../../style/SKILL.md`; read and apply its relevant sections before writing code.

## Framework Decision

Use this order:

1. User explicitly specifies UIKit or SwiftUI.
2. The project's written rules specify a framework for the feature.
3. Existing files in the target feature folder use one framework.
4. SwiftUI for SwiftUI-first projects or iOS 17+ greenfield UI.
5. UIKit for hybrid or UIKit-primary apps.

Gate `@Observable`, `NavigationStack`, `#Preview`, `registerForTraitChanges`, and modern UIKit configuration APIs on the project's deployment target. `swiftui-patterns.md` lists the version floors and fallbacks at the top.

## Implementation Checklist

- Match target-folder imports, base classes, access levels, and dependency style.
- Reuse existing components before creating new ones — see the reuse search in this skill's `SKILL.md`, step 2.
- Use design-system colors, fonts, images, spacing tokens, and localization helpers when the project has them.
- Use a ViewModel or display-state struct for business decisions; views render state, not interpret domain models.
- Keep public API small: display properties in, explicit events out.
- Implement all states in the spec, including empty/error/loading when applicable.
- Add accessibility labels for icon-only controls and preserve minimum tap targets.
- Put layout numbers in the type's `private enum Constant`, even single-use ones — only `0` and `1` stay inline (`swift-ios:style` rule 5). Font sizes become text styles or design-system fonts, and bar or home-indicator offsets become safe-area constraints, not constants.
- For nesting constants into a sub-enum by scope, follow `swift-ios:style` → `references/04a-types.md` §5.7.
- Keep the main protocol (`View`) and protocols that need no code on the declaration; give an additional protocol that needs code its own extension with `// MARK: - <Protocol>` (`swift-ios:style` → `references/02-organization.md` §3.6).
- Prefer the project's own test, snapshot, preview, or fixture patterns when adding verification.

## Naming Defaults

| Element | Pattern |
|---|---|
| View or control | `[Prefix][Feature][Role]View` |
| Cell | `[Prefix][Feature]Cell` |
| ViewModel | `[Prefix][Feature]ViewModel` |
| Model | `[Prefix][Feature]Model` |
| Constants enum | `Constant` as a private nested enum |

`swift-ios:style` → `references/01b-naming-declarations.md` §2.12 owns the prefix rule, including the no-prefix case.

## Verification

Run the narrowest available verification:

- Swift package: `swift test` or the relevant package test target.
- Xcode project/workspace: `xcodebuild test` for the relevant scheme when the scheme is known.
- Lint: `swift-ios:style`'s lint step on the changed files: the project's own SwiftLint or swift-format config, or the bundled SwiftLint config only when the project has neither.
- UI component: snapshot tests, SwiftUI previews, or existing component fixtures if the project has them.

When your brief says another session builds and tests, run only the lint step and report the rest as not checked. Otherwise, a slow `xcodebuild test` or large `swift test` run is no reason to skip it.

If verification is unavailable, report exactly what was skipped and why.
