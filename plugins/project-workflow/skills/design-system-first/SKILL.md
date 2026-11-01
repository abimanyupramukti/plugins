---
name: design-system-first
description: >-
  Use when starting the UI of a new app or screen, adding or changing a
  component, fixing a tap/press/focus/loading interaction, restyling, or before
  showing any UI change to the user — web or iOS. Builds tokens and typed
  components before screens, keeps one look per state, keeps a component
  gallery, and requires a side-by-side check at the target sizes before the
  user sees anything. Also use when the user asks "are components really
  reused?" or catches the same state drawn differently.
---

# Design system first

The user doesn't review components one by one. Screens are assembled from a
small design system, so a fix in one place reaches every screen, and checks
catch drift before the user does.

## Order of work

1. **Tokens**: colour (named for their role, not their hue), spacing scale,
   radii, type. One file: a CSS `:root` block, or a Swift `Tokens` file plus
   the asset catalog. Every colour has the variants the platform needs
   (dark mode, increased contrast).
2. **Components**: typed components that use only tokens: a component
   module on the web (`ui.ts`), or a `Design/Components/` folder on iOS. A new
   look is a variant of an existing component first.
3. **Gallery**: one page (web `/dev/<gallery>`) or a set of previews (SwiftUI)
   that shows every component in every state. New components appear there
   before any screen uses them.
4. **Screens**: compose components only. No inline styles, no one-off classes,
   no colours in screen code. iOS: split stateful screens into a stateless
   `…Content` view (plain values, bindings, an action callback) and a thin
   wrapper, so previews render any state.

## Rules

- **One state, one look.** When several elements show the same state (chosen,
  current, attention, disabled), they read the same pair of tokens
  (`--pick-on` / `--pick-off`). No local overrides.
- **Fix interactions once.** A tap highlight, press, focus or loading fix goes
  into the shared component and reaches every element of that kind. Before
  calling it done, grep for every element of that kind and confirm each goes
  through the shared piece.
- **Never copy a pattern.** If markup or a view is needed twice, it becomes a
  component.
- **Accessibility is part of the component**: tap targets ≥ 44 pt/px, no
  horizontal overflow from 320 px, safe areas, Dynamic Type / large text,
  reduced motion, colour never the only signal.
- Design rationale that a name can't carry goes in the project's docs
  (`docs/DesignSystem.md`), not in code comments.

## Side-by-side check before showing

Before any UI change reaches the user:

1. Screenshot every element that shows the same state or plays the same role,
   next to each other, at the project's target sizes (web: 390 and 320 px,
   plus desktop if supported; iOS: default and an accessibility text size,
   light and dark).
2. Save at review size to `.context/shots/<screen>/` (project-workflow:context-folder).
3. Compare: same row heights, gaps, button sizes, same look for the same state.
   Fix mismatches in the shared piece, then re-shoot.
4. Show the user the side-by-side sheet, not a single screen.

Screenshots are for review. Never add UI automation, end-to-end or snapshot
tests to the project.

## Make it stick

When the user catches a design-system slip, use project-workflow:enforce-feedback
to add a static rule test or lint rule (raw colours outside tokens, classes
written outside component files, inline styles, state colours overridden
locally). For Swift style details, defer to `swift-ios:style-guide`.
