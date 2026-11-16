# Layout Systems

Trade-offs between UIKit layout approaches, and how to handle components with multiple constraint states. Read this when choosing a layout tool or when a component has complex state-driven layout.

---

## Contents

- The Systems
- Multi-State Layout
- Conflict Detection Signals

## The Systems

### NSLayoutConstraint (native)

```swift
private func setupConstraints() {
    titleLabel.translatesAutoresizingMaskIntoConstraints = false
    NSLayoutConstraint.activate([
        titleLabel.topAnchor.constraint(equalTo: topAnchor, constant: 16),
        titleLabel.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 16),
        titleLabel.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -16)
    ])
}
```

**Fits when:**
- Simple, fixed layouts with few constraints
- No external dependency desired
- Team is not using a layout DSL

**Breaks down when:**
- Complex multi-state layouts — activating/deactivating constraints by hand is error-prone (see Multi-State Layout section below)
- Verbose for common patterns (centering, edges, fixed size)

---

### SnapKit

```swift
private func setupConstraints() {
    titleLabel.snp.makeConstraints { make in
        make.top.leading.trailing.equalToSuperview().inset(16)
    }
}
```

**Fits when:**
- Project has SnapKit as a dependency (check project-context: Layout system)
- Common layout patterns (edges, insets, center, fixed size) — SnapKit is significantly less verbose
- Multi-state layouts — `snp.remakeConstraints` is cleaner than activate/deactivate (see below)

**Breaks down when:**
- Project does not use SnapKit — adding a dependency for a single component is not worth it
- Debugging layout issues — NSLayoutConstraint identifiers are easier to read in the view debugger

---

### Other DSLs (Cartography, PinLayout, TinyConstraints)

Apply the same principle as SnapKit — check project-context for the declared layout system. Use the project's DSL consistently; don't mix layout systems in the same codebase without a clear reason.

---

## Multi-State Layout

When a component has **4+ distinct constraint configurations** across states (loading / empty / error / content / compact etc.), toggling individual constraints by hand is fragile.

**The problem with activate/deactivate:**

```swift
// ❌ Fragile — easy to forget to deactivate an old constraint
private var loadingConstraints: [NSLayoutConstraint] = []
private var contentConstraints: [NSLayoutConstraint] = []

func applyLoadingState() {
    NSLayoutConstraint.deactivate(contentConstraints) // must remember this
    NSLayoutConstraint.activate(loadingConstraints)
}
```

If any deactivation is forgotten, old constraints conflict with new ones — the bug appears only at runtime in a specific state.

**The "clear and remake" approach:**

Track the constraints you install for each state and deactivate that exact set before installing the next. Don't reach for `view.removeConstraints(view.constraints)`: a constraint pinning a subview to its container is owned by the **nearest common ancestor** (here, `self`), not the subview, so `subview.removeConstraints(...)` silently misses it and leaves the stale constraint behind — causing the very conflict this approach is meant to prevent.

**NSLayoutConstraint — remake per state:**

```swift
private var stateConstraints: [NSLayoutConstraint] = []

private func applyState(_ state: ViewState) {
    // Deactivate exactly what the previous state installed — tracked explicitly,
    // because container-owned constraints wouldn't be found via a subview's `.constraints`.
    NSLayoutConstraint.deactivate(stateConstraints)

    switch state {
    case .loading:
        stateConstraints = [
            titleLabel.centerXAnchor.constraint(equalTo: centerXAnchor),
            titleLabel.centerYAnchor.constraint(equalTo: centerYAnchor)
        ]
    case .content:
        stateConstraints = [
            titleLabel.topAnchor.constraint(equalTo: topAnchor, constant: 16),
            titleLabel.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 16),
            subtitleLabel.topAnchor.constraint(equalTo: titleLabel.bottomAnchor, constant: 8),
            // ...
        ]
    }

    NSLayoutConstraint.activate(stateConstraints)
}
```

**SnapKit — `remakeConstraints` per state:**

```swift
private func applyState(_ state: ViewState) {
    switch state {
    case .loading:
        titleLabel.snp.remakeConstraints { make in
            make.center.equalToSuperview()
        }
    case .content:
        titleLabel.snp.remakeConstraints { make in
            make.top.leading.trailing.equalToSuperview().inset(16)
        }
        subtitleLabel.snp.remakeConstraints { make in
            make.top.equalTo(titleLabel.snp.bottom).offset(8)
            make.leading.trailing.equalToSuperview().inset(16)
        }
    }
}
```

`remakeConstraints` removes all previously installed SnapKit constraints for that view before installing the new ones — exactly the semantics needed for state-driven layout.

---

## Conflict Detection Signals

| Signal | Convention | Raise |
|---|---|---|
| 4+ distinct constraint states with activate/deactivate toggling | Any | `⚠️` — suggest clear-and-remake approach |
| Using SnapKit in a project that declared `NSLayoutConstraint` | SnapKit | `⚠️` — inconsistency; check project-context |
| Mixing layout systems in same component | Any | `⚠️` — pick one |
| Manual frame layout (`frame =`, `bounds =`) in new code | Any | `ℹ️` — Auto Layout is preferred for adaptive layouts; frame-based is fine for performance-critical custom drawing contexts |
