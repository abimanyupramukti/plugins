# Profile: UIKit to SwiftUI (unproven draft)

Rewriting screens or components from UIKit (view controllers, XIBs, storyboards) to SwiftUI, hosted back into the existing navigation. This draft hasn't been run end to end, so check each line against the codebase while charting and record what differs under the plan file's `Project deviations from the profile`.

- **Source of truth:** the screen's current behaviour plus its design spec. Behaviour (states, navigation, analytics events, accessibility) must match; appearance follows the spec.
- **Legacy surface:** per screen, the view controller, its XIBs and storyboards, cells, delegates and data sources, and the navigation entry points. Order the screens leaf-first, containers last.
- **The add step** may be a SwiftUI component inside the design-system module, or none when a screen is rewritten in place. The rest of the red line still applies.
- **Tier A proof:** the view model or state layer is unchanged and its tests pass, the same analytics events fire, and the accessibility identifiers are kept. Rendering is never assumed identical, so nearly every UI change here is Tier B.
- **Tier B evidence:** before/after per screen state (empty, loading, loaded, error, long content, Dynamic Type at the largest size), from previews of the new view next to screenshots of the old one.
- **Map shape:** (legacy screen/type, new view, hosting point, states covered, tier).
- **Near rule:** layout matches the spec within token rounding → Tier B with evidence. Any behavioural difference goes to the owner list for the product owner.
- **Delete criterion:** the legacy controller, XIBs and segues have no references, and the deep links and entry points route to the new view.
- **Likely traps:**
  - `UIHostingController` sizing in table and collection cells
  - keyboard avoidance
  - safe-area differences
  - navigation bar appearance leaking between hosted and UIKit screens
  - lifecycle events that analytics depend on (`viewDidAppear` vs `onAppear`)
