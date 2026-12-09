# Component Intake and Spec

Read this when the user provides a Figma URL, image, screenshot, rough idea, or existing spec for a UIKit or SwiftUI component.

## Design Sources

### Figma URL

Use the Figma tool available in the current environment to retrieve design context and screenshots. Tool names vary by agent — use the connected Figma MCP's design-context call for a design node (e.g. a `get_design_context`-style tool) plus its image-export tool.

- Extract `fileKey` and `nodeId` from `figma.com/design/:fileKey/...?...node-id=:nodeId`.
- Convert URL node IDs from `1-2` to `1:2`.
- If the URL has no `node-id`, ask for a node-specific URL.
- Treat generated design code as reference material, not final Swift.
- Use project design-system pointers from the project-context report for colors, fonts, spacing tokens, icons, and assets instead of raw hex or pixel values copied from Figma.
- If no Figma tool is connected and no screenshot is available, ask for a screenshot/export or for Figma tooling to be enabled.

### Image or Screenshot

Inspect visual hierarchy, spacing, typography weight, color roles, layout breakpoints, visible states, and interaction affordances. Translate pixel values into project token names when the project exposes them.

### Existing Spec

Skip brainstorming. Summarize the component name, framework, state model, data inputs, callbacks, and unresolved assumptions. Proceed only when blocking ambiguity is resolved.

## Data and API Verification

Before writing a spec for production code, search the codebase for existing models, network responses, DTOs, feature flags, strings, and design-system components that already supply the required data or UI. Cite exact type, property, path, or symbol names in the spec when found.

Do not invent:

- endpoint URLs
- JSON keys
- visibility conditions
- feature-flag names
- analytics event names
- localization keys

Ask for these values when they are required and not discoverable. For how to document explicit assumptions, see this skill's Ambiguity Policy.

## Brainstorming Without a Design

Ask one focused round of questions, then synthesize a spec. Cover only what affects implementation:

- Purpose: where the component appears and what job it performs.
- Anatomy: title, subtitle, image, icon, badge, action, list, input, etc.
- Public API: data passed in and events emitted.
- States: default, loading, empty, error, disabled, selected, highlighted.
- Framework: UIKit or SwiftUI when project context and target folder do not make it clear.
- Location: shared design-system component or feature-local view.

With the question tool when the agent has one (AskUserQuestion in Claude Code), ask Framework and Location as choices and States as a multi-select, and Purpose, Anatomy and Public API as free text; otherwise ask the whole round in one message, and wait.

Avoid blocking on purely cosmetic preferences unless they affect data, accessibility, or architecture.

## Spec Template

Use this shape for the written spec:

```text
Component:   [Prefix][Name][View|Cell|Button|Card|...]
Framework:   UIKit | SwiftUI
Location:    Shared component library OR [Feature]/View/

Anatomy:
  - ...

Public API:
  Properties: ...
  Callbacks:  ...

States:
  - ...

Interactions:
  - ...

Measurements:
  - padding, spacing, corner radii, icon sizes

Colors:   project design system source or token names
Fonts:    project design system source or token names

Data and API:
  Source:       existing model/field, new endpoint, or local state
  New endpoint: exact URL and response shape, only if confirmed
  Visibility:   exact rule, flag, API field, or always visible

Accessibility:
  - labels for icon-only elements
  - minimum 44x44 pt tap targets
  - Dynamic Type or fixed-size rationale
```

Confirm the spec before code when the user is brainstorming, the design is incomplete, or API/data/visibility choices are unresolved. If the user provides a complete spec and explicitly asks to implement now, restate assumptions briefly and proceed.
