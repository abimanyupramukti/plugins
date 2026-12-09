# Component Codegen Workflow

Read this after the component spec is ready and before writing UIKit or SwiftUI code.

## Mandatory Context Chain

`SKILL.md` step 4 sets the order. What to take from each step:

1. The project-context report (`../../../references/project-context.md`)
   - Read `Resolved Style` for type prefix, line length, indentation, layout system, callback style, ViewModel binding, subview lifecycle, Swift version, and deployment target.
   - Read `Codebase Pointers` for design-system colors, fonts, assets, base classes, helpers, and localization.
2. `architecture.md` (this skill's architecture guidance)
   - Resolve component anatomy, communication, binding, layout, and SwiftUI deployment-target gates.
   - Surface conflicts before generating code.
3. `swift-ios:style`
   - Apply its "Rules to apply while writing" to every file you write; open a reference file only for a case the list does not cover.
   - After writing, run its linter step on the files you created or changed (this skill's `SKILL.md`, step 6).

For agents without direct skill invocation, treat `swift-ios:style` as a pointer to `../../style/SKILL.md`; read and apply the relevant sections inline before writing code.

## Framework Decision

Use this order:

1. User explicitly specifies UIKit or SwiftUI.
2. Project context specifies a framework for the feature.
3. Existing files in the target feature folder use one framework.
4. SwiftUI for SwiftUI-first projects or iOS 17+ greenfield UI.
5. UIKit for hybrid or UIKit-primary apps.

Gate `@Observable`, `NavigationStack`, `#Preview`, `registerForTraitChanges`, and modern UIKit configuration APIs against the deployment target in the project-context report. The version floors and fallbacks are listed at the top of `swiftui-patterns.md`.

## Implementation Checklist

- Match target-folder imports, base classes, access levels, and dependency style.
- Reuse existing components before creating new ones — see the reuse search in this skill's `SKILL.md`, step 2.
- Use design-system colors, fonts, images, spacing tokens, and localization helpers when project context points to them.
- Use a ViewModel or display-state struct for business decisions; views should render state, not interpret domain models.
- Keep public API small: display properties in, explicit events out.
- Implement all states in the spec, including empty/error/loading when applicable.
- Add accessibility labels for icon-only controls and preserve minimum tap targets.
- Put layout numbers in the type's `private enum Constant`, even single-use ones — only `0` and `1` stay inline (`swift-ios:style` rule 5). Font sizes become text styles or design-system fonts, and bar or home-indicator offsets become safe-area constraints, not constants.
- For nesting constants into a sub-enum by scope, follow the rule owned by `swift-ios:style` → `references/04a-types.md` §5.7.
- Put protocol conformances in their own extensions with `// MARK: -`.
- Prefer project-local test, snapshot, preview, or fixture patterns when adding verification.

## Naming Defaults

| Element | Pattern |
|---|---|
| View or control | `[Prefix][Feature][Role]View` |
| Cell | `[Prefix][Feature]Cell` |
| ViewModel | `[Prefix][Feature]ViewModel` |
| Model | `[Prefix][Feature]Model` |
| Constants enum | `Constant` as a private nested enum |

The prefix rule itself (including the no-prefix-configured case) is owned by `swift-ios:style` → `references/01b-naming-declarations.md` §2.12.

## Verification

Run the narrowest available verification:

- Swift package: `swift test` or the relevant package test target.
- Xcode project/workspace: `xcodebuild test` for the relevant scheme when the scheme is known.
- Lint: `swift-ios:style`'s lint step on the changed files: the project's own SwiftLint or swift-format config, or the bundled SwiftLint config only when the project has neither.
- UI component: snapshot tests, SwiftUI previews, or existing component fixtures if the project has them.

Run `xcodebuild test` or a large `swift test` as a background command when the agent has one, continuing on its completion notice; otherwise in the foreground with the longest timeout. A slow run is no reason to skip it.

If verification is unavailable or too expensive, report exactly what was skipped and why.
