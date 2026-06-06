---
name: component
description: Use when the user wants to create a Swift UIKit or SwiftUI component, view, screen, or cell — regardless of starting point or project. Invoke when the user provides a design (Figma URL, image, screenshot), says "implement this design", "build this screen", "create a component for X", "I want to experiment with Y", "let's brainstorm a Z component", or wants to build any new UIKit/SwiftUI UI element. Handles design analysis, brainstorming (when no design exists), spec creation, and code generation. Reads project conventions via swift-ios:project-context and applies architectural patterns via swift-ios:component-architecture.
---

# Swift Component Builder

Creates production-ready Swift components starting from whatever you have — a design, a vague idea, or an existing spec.

**Three entry points, one destination: a confirmed spec → code.**

## Scope

This skill owns the **component workflow**: gathering intent, producing a confirmed spec, orchestrating the skill chain, and generating code.

It does not own style rules, architectural patterns, or project-specific facts. Those belong to sibling skills:

- **`swift-ios:project-context`** — type prefix, design system paths, layout system, callback/binding/lifecycle conventions
- **`swift-ios:component-architecture`** — component anatomy, view communication, data binding, layout patterns, conflict detection
- **`swift-ios:style-guide`** — naming, formatting, access control, `[weak self]`, `@MainActor`, MARK ordering

---

## Phase 1: Get to a Spec

Detect which entry point applies and follow that branch. All branches end with a written spec confirmed by the user before any code is written.

---

### Branch A — Design provided (Figma URL or image)

**If a Figma URL is provided:**
Use whichever Figma MCP tool is connected in this environment to retrieve the design context. The Framelink Figma MCP exposes `mcp__Framelink_Figma_MCP__get_figma_data` (and `mcp__Framelink_Figma_MCP__download_figma_images` for raster assets); other Figma MCPs expose equivalents. Pass `fileKey` and `nodeId` extracted from the URL.
- `figma.com/design/:fileKey/...?node-id=:nodeId` → convert `-` to `:` in nodeId
- The returned representation is a reference, not final output. Adapt to the project's stack and conventions, and use the design-system pointers from `swift-ios:project-context` for color/font/spacing values instead of raw hex/px values from the Figma node.
- If no Figma MCP is connected, ask the user to install one rather than guessing values from the URL alone.

**If an image/screenshot is provided:**
Read it carefully. Note visual hierarchy, spacing, typography weight, color roles, and interactive elements.

**Before writing the spec**, search the codebase for existing models, network responses, or API types that already provide the data the design requires. Avoid assuming a new endpoint is needed when the data already exists — and never invent one when it doesn't.

From the design, extract the spec (see Spec Format below).

---

### Branch B — No design (experimenting / brainstorming)

When the user has an idea but no visual, run a focused brainstorm before writing any code. Ask only what you need — one round of questions, then synthesize into a spec.

Cover:
- **Purpose** — What problem does this component solve? Where does it appear?
- **Anatomy** — What are the visual parts? (title, subtitle, icon, badge, action button, etc.)
- **Public API** — What data does the parent pass in? What events does the component emit?
- **States** — Default, empty, loading, error, disabled, selected?
- **UIKit or SwiftUI?** — See decision tree below; ask if ambiguous.
- **Location** — Shared component library or feature-local?

After getting answers, write the spec. Do not start coding until the user confirms it.

---

### Branch C — Spec already exists

If the user pastes or describes a spec, skip brainstorming. Confirm you've understood it correctly with a brief summary, then proceed to Phase 2.

---

### Spec Format

Write this out and get confirmation before coding:

```
Component:   <PREFIX>[Name][View|Cell|Button|Card|...]
Framework:   UIKit | SwiftUI
Location:    Shared component library OR [Feature]/View/

Anatomy:
  - (list each visual sub-element)

Public API:
  Properties: (data the component displays)
  Callbacks:  (actions it emits)

States:
  - (default, loading, disabled, selected, error, etc.)

Interactions:
  - (tap targets, gestures, animations)

Measurements:
  - (padding, spacing, corner radii, icon sizes)

Colors:   (use project design system — from project-context Codebase Pointers)
Fonts:    (use project design system — from project-context Codebase Pointers)

Data & API:
  Source:       (existing model/field, new endpoint, or local state — cite exact type and field name)
  New endpoint: (URL and response shape — confirm with user; never infer from naming patterns)
  Visibility:   (what condition shows/hides this component — feature flag, API field, plan type, always visible?)

Accessibility:
  - (labels for icon-only elements, minimum 44×44 pt tap targets)
```

**Do NOT assume anything ambiguous — ask.** This especially applies to:
- API endpoint URLs — never infer from naming patterns
- JSON key names — always cite the exact field from the codebase or ask
- Visibility / show conditions — never copy the pattern from a similar component without confirming

The only exception: if the user explicitly says "just make assumptions", document each assumption as a `// ASSUMPTION:` comment at the point of use and proceed.

---

## Phase 2: Code Generation

After the spec is confirmed, execute this skill chain in order. Steps 1–3 are **mandatory preconditions** for writing any code — skipping them produces a component that hardcodes raw colors/fonts, names types without the project prefix, uses a layout system the project doesn't, and conflicts with project conventions on first review. This is true even for a simple one-paragraph request like "build me a card cell": short requests still need the project's design tokens and conventions, and a general-purpose agent's Swift knowledge is not a substitute for what the sibling skills resolve.

### Step 1 — Invoke `swift-ios:project-context` (mandatory)

This is the only place the type prefix, design system file paths, layout system, callback style, ViewModel binding, and subview lifecycle live. Without invoking it, you will guess at values that conflict with the project. Invoke it before reading any other reference — do not skip to Step 2 even if the spec already looks complete.

Read `## Resolved Style` for:
- **Type prefix** → used in all names (`<PREFIX>[Name]View`)
- **Layout system** → which layout tool to use
- **Callback style** → view communication pattern
- **ViewModel binding** → data binding pattern
- **Subview lifecycle** → `lazy` vs init-time subview setup

Read `## Codebase Pointers` for:
- **Design system colors** → where color values come from
- **Design system fonts** → where font values come from
- **Base view controller / view model** → which classes to inherit from (if any)

### Step 2 — Invoke `swift-ios:component-architecture` (mandatory)

It reads from project-context and:
- Provides the UIKit or SwiftUI component anatomy shell
- Applies the project's chosen communication, binding, and layout patterns
- Surfaces any conflicts between project conventions and this specific component (e.g. too many closures for a required-contract scenario, `@Published` fine-grained in UIKit)

Resolve any conflicts before proceeding to code generation.

### Step 3 — Invoke `swift-ios:style-guide` (mandatory)

It reads from project-context and enforces:
- Naming conventions (`<PREFIX>`, casing, fluency)
- Formatting, MARK ordering, access control
- `[weak self]`, `@MainActor`, force-operator restrictions

### Step 4 — Generate code

Emit code that applies the anatomy and patterns from `swift-ios:component-architecture` and satisfies the rules from `swift-ios:style-guide`. Use the design-system pointers from project-context for color and font references instead of raw values.

---

### Protocol Conformances

Each conformance in its own extension with a MARK:

```swift
// MARK: - UITableViewDataSource
extension <PREFIX>MyView: UITableViewDataSource { ... }
```

### Naming

| Element | Pattern |
|---|---|
| View / Control | `<PREFIX>[Feature][Role]View` |
| Cell | `<PREFIX>[Feature]Cell` |
| ViewModel | `<PREFIX>[Feature]ViewModel` |
| Model | `<PREFIX>[Feature]Model` |
| Constants enum | `Constant` (private, nested) |

---

## UIKit vs. SwiftUI

```
User specifies? → Use that.
Project-context Conventions specify for this feature? → Follow that.
Existing files in the target feature folder use one framework? → Match them (stay consistent).
Otherwise → UIKit (conventional primary stack for hybrid apps).
```
