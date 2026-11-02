---
name: component-builder
description: >-
  Use when the user wants to create or modify a Swift UIKit or SwiftUI
  component, view, screen, cell, control, or reusable UI element — from a
  Figma URL, image, or screenshot, an "implement this design" / "build this
  screen" / "create a component" request, a rough idea to brainstorm, or an
  existing UI spec to code-generate.
---

# Swift Component Builder

Create production-ready UIKit or SwiftUI components from a design, screenshot, rough idea, or existing spec.

## Responsibilities

This skill owns the component workflow:

- Gather enough intent to form a buildable spec.
- Verify data, API, visibility, design-system, and target-folder assumptions against the repo.
- Orchestrate sibling skills before code generation.
- Generate or patch Swift code using project conventions.

It does not define style rules, architecture rules, or project facts. Use:

- `swift-ios:project-context` for type prefix, line length, indentation, tooling, design-system paths, layout system, callback style, ViewModel binding, subview lifecycle, deployment target, and Swift version.
- `swift-ios:component-architecture` for component anatomy, communication, data binding, layout, SwiftUI patterns, and conflict detection — including *where* the `Constant` enum sits in a component's shell.
- `swift-ios:style-guide` for naming, formatting, MARK ordering, access control, weak-self discipline, force-operator restrictions, and tooling guidance — including the `Constant` scoping/nesting and naming rule itself.
- `swift-ios:style-review` for checking the finished code against the style guide rule by rule.

If your agent cannot invoke namespaced sibling skills directly, read the sibling skill directory's `SKILL.md` and follow the relevant section inline.

## Workflow

1. Detect the entry point.
   - Figma URL, image, or screenshot: read `references/intake-and-spec.md`.
   - Rough idea or brainstorming request: read `references/intake-and-spec.md`.
   - Existing spec: read `references/intake-and-spec.md` only long enough to confirm unresolved assumptions.
2. Search the codebase before designing anything.
   - **Data**: existing models, network responses, feature flags, and localization keys the spec needs.
   - **Reuse**: for every piece the spec needs — icon, badge, tag, tooltip, row, button, cell — search the whole codebase for something that already does it, not only the design-system package. Grep for the behavior (`Tooltip`, `PopTip`, `Tag`, `Badge`, `Chip`) and read how neighbouring features on the same screen are built. Reuse or extend what exists; create a new type only when nothing fits. Your final response lists each new type and what you searched before creating it.
   - **Assets**: match the format of recently added image assets — `git log --diff-filter=A --name-only --format= -- '*.imageset/*' | head -40`. If they are PNGs, export `@2x` and `@3x` PNGs from the design; don't add SVG or PDF just because the design tool exports it.
3. Produce or confirm a written spec. Ask only about blocking ambiguity: API fields, visibility rules, target framework, component location, missing assets, or unsupported states.
4. After the spec is ready, run these sibling skills in order, before writing any Swift. They carry the project's type prefix, design tokens, layout system, and callback conventions; code written without them compiles but does not match the codebase.
   1. `swift-ios:project-context`
   2. `swift-ios:component-architecture`
   3. `swift-ios:style-guide`

   Skip them only when the user asks for generic sample code outside a project.
5. Read `references/codegen-workflow.md` for what to take from each of those skills, the UIKit/SwiftUI decision, and the implementation checklist.
6. Generate code, run `swift-ios:style-guide`'s lint step (the project's own linter or formatter, as that skill specifies) on every file you created or changed and fix what it reports on the lines you wrote or changed, then run the narrowest available verification. Your final response states the lint command and its result — a component isn't done until that's reported.
7. Review the files with `swift-ios:style-review` in after-writing mode: fix every `FAIL`, review again, and stop after two passes. Include its summary in your final response.

## Ambiguity Policy

Do not invent endpoint URLs, JSON keys, feature-flag names, analytics event names, localization keys, or visibility conditions. Ask when those values are required and cannot be found.

For cosmetic uncertainty, make conservative choices that match the project and document only meaningful assumptions. If the user explicitly says to make assumptions, list each one in your reply with the file and symbol that depends on it, not as code comments.
