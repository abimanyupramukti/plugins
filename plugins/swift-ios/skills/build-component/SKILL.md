---
name: build-component
description: >-
  Builds UIKit or SwiftUI components, views, screens and cells with an
  architecture that fits the project, from a Figma link, screenshot, rough
  idea or spec. Use when creating or changing UI in Swift, or when choosing a
  component's architecture: view communication (closures, delegate, Combine),
  data binding (@Published, @Observable), layout or internal structure.
---

# Build a Swift Component

Create production-ready UIKit or SwiftUI components from a design, screenshot, rough idea, or existing spec, with an architecture that fits both the project's conventions and the component.

## Responsibilities

This skill owns the component workflow and its architecture decisions:

- Gather enough intent to form a buildable spec.
- Verify data, API, visibility, design-system, and target-folder assumptions against the repo.
- Decide the component's architecture (anatomy, communication, data binding, layout) and surface conflicts with the project's conventions before code generation.
- Generate or patch Swift code using project conventions.

It does not define style rules or project facts. Use:

- The project-context report (`../../references/project-context.md`, resolver `../../scripts/resolve_project_context.py`) for type prefix, line length, indentation, tooling, design-system paths, layout system, callback style, ViewModel binding, subview lifecycle, deployment target, and Swift version.
- `references/architecture.md` for component anatomy, communication, data binding, layout, SwiftUI patterns, and conflict detection — including *where* the `Constant` enum sits in a component's shell.
- `swift-ios:style` for naming, formatting, MARK ordering, access control, weak-self discipline, force-operator restrictions, and tooling guidance — including the `Constant` scoping/nesting and naming rule itself — and its review procedure for checking the finished code rule by rule.

If your agent cannot invoke namespaced skills directly, read `../style/SKILL.md` and follow the relevant section inline.

**Only an architecture question** ("should this use a delegate or closures?", "how should the view model feed this view?"): run the resolver, follow `references/architecture.md`, and stop at the decision and any conflicts. Skip the spec and code steps below.

## Workflow

When the agent has a task list (TaskCreate in Claude Code, `update_plan` in Codex), track steps 2–7 as items there; otherwise follow the step numbers.

1. Detect the entry point.
   - Figma URL, image, or screenshot: read `references/intake-and-spec.md`.
   - Rough idea or brainstorming request: read `references/intake-and-spec.md`.
   - Existing spec: read `references/intake-and-spec.md` only long enough to confirm unresolved assumptions.
2. Search the codebase before designing anything.
   - **Data**: existing models, network responses, feature flags, and localization keys the spec needs.
   - **Reuse**: for every piece the spec needs — icon, badge, tag, tooltip, row, button, cell — search the whole codebase for something that already does it, not only the design-system package. Grep for the behavior (`Tooltip`, `PopTip`, `Tag`, `Badge`, `Chip`) and read how neighbouring features on the same screen are built. Reuse or extend what exists; create a new type only when nothing fits. Your final response lists each new type and what you searched before creating it.
   - **Assets**: match the format of recently added image assets — `git log --diff-filter=A --name-only --format= -- '*.imageset/*' | head -40`. If they are PNGs, export `@2x` and `@3x` PNGs from the design; don't add SVG or PDF just because the design tool exports it.
3. Produce or confirm a written spec. Ask only about blocking ambiguity: API fields, visibility rules, target framework, component location, missing assets, or unsupported states. Ask them in one round: framework and location as choices with the question tool when the agent has one (AskUserQuestion in Claude Code), API fields, flags and rules as free text; otherwise all in one message, and wait.
4. After the spec is ready, do these in order, before writing any Swift. They carry the project's type prefix, design tokens, layout system, and callback conventions; code written without them compiles but does not match the codebase.
   1. Run the project-context resolver: `python3 <this-skill-dir>/../../scripts/resolve_project_context.py <project-root>` (`../../references/project-context.md` §Run the resolver now).
   2. Apply `references/architecture.md` and surface any conflict.
   3. Load `swift-ios:style`.

   Skip them only when the user asks for generic sample code outside a project.
5. Read `references/codegen-workflow.md` for what to take from each of those steps, the UIKit/SwiftUI decision, and the implementation checklist.
6. Generate code, run `swift-ios:style`'s lint step (the project's own linter or formatter, as that skill specifies) on every file you created or changed and fix what it reports on the lines you wrote or changed, then run the narrowest available verification. Your final response states the lint command and its result — a component isn't done until that's reported.
7. Review the files with `swift-ios:style`'s review procedure (its `references/review.md`) in after-writing mode: fix every `FAIL`, review again, and stop after two passes. Include its summary in your final response.

## Ambiguity Policy

Do not invent endpoint URLs, JSON keys, feature-flag names, analytics event names, localization keys, or visibility conditions. When those values are required and cannot be found, ask for them as free text in the step 3 round: only the user knows those names.

For cosmetic uncertainty, make conservative choices that match the project and document only meaningful assumptions. If the user explicitly says to make assumptions, list each one in your reply with the file and symbol that depends on it, not as code comments.
