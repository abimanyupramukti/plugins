# Component Codegen Workflow

Read this after the component spec is ready and before writing UIKit or SwiftUI code.

## Mandatory Skill Chain

Run these sibling skills in order:

1. `swift-ios:project-context`
   - Read `Resolved Style` for type prefix, line length, indentation, layout system, callback style, ViewModel binding, subview lifecycle, Swift version, and deployment target.
   - Read `Codebase Pointers` for design-system colors, fonts, assets, base classes, helpers, and localization.
2. `swift-ios:component-architecture`
   - Resolve component anatomy, communication, binding, layout, and SwiftUI deployment-target gates.
   - Surface conflicts before generating code.
3. `swift-ios:style-guide`
   - Use `SKILL.md` as the high-level router, then read the reference files for each rule family before applying them.
   - For component codegen, use the `New Swift file, component, screen, cell, or broad rewrite` standard reference set, then add any conditional references named there for the code being written.

Do not write Swift code before these three checks unless the user is explicitly asking for generic sample code outside a project.

For agents without direct skill invocation, treat each sibling skill name as a pointer to its adjacent `SKILL.md`; read and apply the relevant sections inline before writing code.

## Framework Decision

Use this order:

1. User explicitly specifies UIKit or SwiftUI.
2. Project context specifies a framework for the feature.
3. Existing files in the target feature folder use one framework.
4. SwiftUI for SwiftUI-first projects or iOS 17+ greenfield UI.
5. UIKit for hybrid or UIKit-primary apps.

Gate `@Observable`, `NavigationStack`, `#Preview`, and modern UIKit configuration APIs against the deployment target reported by `project-context`.

## Implementation Checklist

- Match target-folder imports, base classes, access levels, and dependency style.
- Reuse existing design-system components before creating new primitives.
- Use design-system colors, fonts, images, spacing tokens, and localization helpers when project context points to them.
- Use a ViewModel or display-state struct for business decisions; views should render state, not interpret domain models.
- Keep public API small: display properties in, explicit events out.
- Implement all states in the spec, including empty/error/loading when applicable.
- Add accessibility labels for icon-only controls and preserve minimum tap targets.
- Keep raw numeric constants local to layout unless they are reused or represent design tokens.
- For nesting constants into a sub-enum by scope, follow the rule owned by `swift-ios:style-guide → references/04-types-and-optionals.md §5.7`.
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

The prefix rule itself (including the no-prefix-configured case) is owned by `swift-ios:style-guide → references/01-naming.md §2.12`.

## Verification

Run the narrowest available verification:

- Swift package: `swift test` or the relevant package test target.
- Xcode project/workspace: `xcodebuild test` for the relevant scheme when the scheme is known.
- Lint/format: project-local SwiftLint or swift-format paths from `project-context`.
- UI component: snapshot tests, SwiftUI previews, or existing component fixtures if the project has them.

If verification is unavailable or too expensive, report exactly what was skipped and why.
