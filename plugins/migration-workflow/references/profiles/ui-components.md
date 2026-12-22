# Profile: UI components (unproven draft)

Replacing ad-hoc views (buttons, chips, cards, sheets) with design-system components. This draft hasn't been run end to end, so check each line against the codebase while charting and record what differs under the plan file's `Project deviations from the profile`.

- **Source of truth:** the design system's component library (variants, states, sizes). It owns appearance; the code owns the API names.
- **Legacy surface:** custom subclasses, XIB-based views, SwiftUI one-offs, and style helpers applied to plain controls. Count each by component family and package.
- **Tier A proof:** the replacement renders pixel-identically in every state the call site uses. Check with snapshot comparisons in a scratch project; commit snapshot tests only if the user asks. Also check that the accessibility label and traits are unchanged.
- **Tier B evidence:** a before/after per call-site family and state (normal, highlighted, disabled, loading), using the evidence kit.
- **Map shape:** (legacy type, variant/config, new component, variant, tier).
- **Near rule:** same layout with token-level differences only (colour snap, corner radius step) is Tier B. A different layout goes to the owner list.
- **Delete criterion:** the legacy type has no references, and its XIBs and assets are removed.
- **Likely traps:**
  - IB-instantiated custom classes (module name in the XIB)
  - intrinsic size changes that break Auto Layout
  - tap target changes
  - Dynamic Type differences
