# Profile: design tokens (proven)

Colours, text styles, spacing, shadows, separators and gradients moving from scattered legacy APIs into one design-system module. Proven end to end on a 30+ PR palette migration. The colour rules below are the tested ones; the other token kinds reuse the shape with their own "near" rule.

## Source of truth
- **The design file owns values** and is owned by design: never regenerate or hand-edit it. When code drifts from it, the design file wins and the change ships as Tier B.
- **The code's word order owns names** (`darkNeutral300`, not `neutral-dark-300`). The design file is renamed to match through owner sync.
- **Never invent a token.** A code value the design file lacks goes on the owner list.
- **Exception: value-named dynamic (light/dark) pairs** come from the code's existing pairs, snapped to palette entries. Role-named semantic tokens (`textPrimary`) are rejected: their names and values drift, and they clash with platform names (`label`, `primary`).

## Legacy surface to inventory
For colours:
- generated asset enums (SwiftGen)
- the app's Xcode-generated asset symbols
- proxy or "system colour" indirections
- style-guide `UIColor` extensions
- ObjC colour-name enums
- hex and RGB literals in Swift and ObjC
- `.white` / `.black`
- system colours
- IB colours (storyboards, XIBs)

## Tier A proof
The **migration-map fixture**: rows of (old name, old hex, new name, tier), with tests that:
- assert every Tier A row's new colour equals its old hex in light mode
- assert every new name exists in the palette
- assert the row and tier counts

A palette value table (name, colour, hex) is tested in light and dark. Tier A never needs a screenshot.

## Near rule
- **Distance:** CIEDE2000 (ΔE00) against opaque core palette entries (`scripts/de00.py`; `scripts/` paths here are in the migrate skill's directory, `skills/migrate/scripts/`, not the project's).
- **Exact match:** Map (A).
- **ΔE00 ≤ 2.0:** Snap (B).
- **ΔE00 > 2.0:** owner list.
- **Distance measure for owners:** below 1 is invisible, 2–3.5 is visible side by side, above 5 is clearly different.

## Catalog layout
- **Opaque colour sets** in one module catalog, with kebab-case names (`blue-500`) and generated members `UIColor.blue500` / `Color.blue500`.
- **Alpha stays in code** (`withAlphaComponent`).
- **Feature-only colours:** a value with no close core match and a single owner goes in a folder named after the owner in plain words with spaces (`Video Template`). Its assets carry the owner's prefix (`video-template-*`) so the folder can be split out later. Never per-package catalogs.
- **Never-map targets:** brand and transit-line colours live in their own folders and are never offered as replacements for UI colours.
- **Translucent folder (IB only):** `<base>-alpha-<10…90>` from base palette entries. A test checks each one equals its base plus the opacity step. New steps need approval.
- **Dynamic folder:** `dynamic<LightPaletteName>`. A test checks that both appearances equal the named palette entries and that no two dynamic colours share a pair.
- **Ask before adding any colour set**, in any folder.
- **Moving sets between folders reorders the generated file:** regenerate it in the same commit. The generator may also rewrite unrelated generated files; revert those.
- **Keep the generated file out of the formatter:** use an ignore-file header and one-line members, so a CI formatter bot doesn't push re-wrap commits onto your branch.

## Traps
- **App asset symbols shadow the module.** Xcode generates internal `UIColor.<name>` members from any app catalog, and these silently win over the module's same-named members. A slice can compile and move nothing. Compile the module's catalog into the app target and delete the app's own catalog. Never add a colour set to an app catalog.
- **IB looks up named colours only in the nib's own bundle.**
  - App storyboards see the catalog only when the app target compiles it.
  - Package XIBs never see it, so they render the fallback saved in the XIB (light only). Keep those fallbacks equal to the catalog, and re-check them whenever a value changes.
  - If dark mode reaches those screens, move the colours to code.
- **IB alpha doesn't survive.** A named colour with an `alpha` XML attribute, or an `@IBInspectable` opacity, is overwritten by the opaque catalog colour at runtime. Use the Translucent folder.
- **Older XIBs store Generic RGB.** `ibtool` converts to sRGB at build time (`#216BFF` renders as `#2884FF`), so classify IB colours by the rendered value, not the XML text.
- **SwiftUI short form:** `.foregroundStyle`, `.fill` and other `ShapeStyle`/`Any` positions need `Color.x`, not `.x`. Write the type prefix only where inference fails (`ShapeStyle`, `Any` dictionaries, `.cgColor`).
- **ObjC access** goes through `@objc(objc_<name>)` on generated members, with an `@import` in the prefix header. This follows Apple's advice to prefix category methods.
- **Composites:** a gradient moves whole or not at all.
- **Lost dark variants:** a site that only loses a dark variant while the app is locked to light is Tier A, with a PR note.
- **Mechanical follow-up commit:** soft-deprecated `.foregroundColor(...)` → `.foregroundStyle(...)` in the slice's scope. Leave attributed-string keys alone.

## Final sweep
Member import visibility (SE-0444) on for all app, extension and test targets and the packages, with imports added from compiler errors (`scripts/fix_missing_imports.py`). Nobody hand-adds imports during slices.

## Delete criterion
The legacy APIs (generated enums, app catalogs, style-guide helpers, ObjC colour enums) have no callers, and the module tests plus the final sweep pass.

## Other token kinds
They use the same steps with their own "near" rule:
- **Text styles:** size + weight + line height + tracking. In UIKit, line height is min = max with half the extra as a baseline shift; use tracking, never kern.
- **Spacing:** the scale step. Off-scale values go to the owner list.
- **Shadows:** level.
- **Separators:** one mechanism.
- **Gradients:** whole-gradient match.

## Scripts
- `scripts/de00.py`: ΔE00 per pair, or `--nearest` to rank candidates.
- `scripts/design-tokens/add_colorset.py`: creates opaque colour sets, optionally with a dark appearance, after the user approves them.
  - It doesn't run the generator or touch tests. Afterwards, regenerate the members and add the value-table and fixture rows by hand.
- `scripts/design-tokens/ib_named_colors.py`: rewrites literal IB colours to named ones from a mapping JSON.
  - It adds the "Named colors" capability and a sorted sRGB `<namedColor>` fallback.
- `scripts/strip_type_prefix.py`: the `UIColor.`/`Color.` prefix cleanup used at the final sweep.
