---
name: component-builder
description: >-
  Use when the user wants to create or modify a Swift UIKit or SwiftUI
  component, view, screen, cell, control, or reusable UI element. Trigger for
  Figma URLs, images, screenshots, "implement this design", "build this screen",
  "create a component", component brainstorming, or codegen from an existing UI
  spec. Handles design intake, repo data checks, spec drafting, and Swift code
  generation by chaining swift-ios:project-context,
  swift-ios:component-architecture, and swift-ios:style-guide. Works across
  agents: if direct skill chaining is unavailable, read the referenced sibling
  SKILL.md files and follow them inline.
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
- `swift-ios:component-architecture` for component anatomy, communication, data binding, layout, SwiftUI patterns, and conflict detection.
- `swift-ios:style-guide` for naming, formatting, MARK ordering, access control, weak-self discipline, force-operator restrictions, and tooling guidance.

If your agent cannot invoke namespaced sibling skills directly, read the sibling skill directory's `SKILL.md` and follow the relevant section inline.

## Workflow

1. Detect the entry point.
   - Figma URL, image, or screenshot: read `references/intake-and-spec.md`.
   - Rough idea or brainstorming request: read `references/intake-and-spec.md`.
   - Existing spec: read `references/intake-and-spec.md` only long enough to confirm unresolved assumptions.
2. Search the codebase for existing models, network responses, feature flags, localization, assets, and design-system components needed by the spec.
3. Produce or confirm a written spec. Ask only about blocking ambiguity: API fields, visibility rules, target framework, component location, missing assets, or unsupported states.
4. After the spec is ready, read `references/codegen-workflow.md` and execute its mandatory skill chain.
5. Generate code, then run the narrowest available verification.

## Ambiguity Policy

Do not invent endpoint URLs, JSON keys, feature-flag names, analytics event names, localization keys, or visibility conditions. Ask when those values are required and cannot be found.

For cosmetic uncertainty, make conservative choices that match the project and document only meaningful assumptions. If the user explicitly says to make assumptions, add `// ASSUMPTION:` comments at the exact points where production code depends on them.
