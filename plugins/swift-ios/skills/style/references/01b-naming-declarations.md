# 2. Naming — Declarations

> Continuation of `01a-naming-usage.md` (§2.1–2.9), with the same Foundations above every rule.

## Contents

- 2.10 Delegate methods
- 2.11 Argument labels
- 2.12 Project-specific type prefix
- 2.13 Avoid abbreviations
- 2.14 No "Optional" in optional names
- 2.15 Static/class properties returning the declaring type
- 2.16 Nested types — domain nouns over generic suffixes
- 2.17 Closure parameters — avoid shadowing; mark unused with `_`

## 2.10 Delegate methods

The first parameter of every delegate method is the source object, **unlabeled**, as in UIKit (`tableView(_:didSelectRowAt:)`); this lets one delegate serve multiple instances.

When the source is the only argument:
- Returns `Void`: base name = source type + indicative verb; argument unlabeled.
  - `func scrollViewDidBeginScrolling(_ scrollView: UIScrollView)`
- Returns `Bool`: base name = source type + indicative/conditional verb; argument unlabeled.
  - `func scrollViewShouldScrollToTop(_ scrollView: UIScrollView) -> Bool`
- Returns another value: base name is a noun phrase; argument labeled with a preposition.
  - `func numberOfSections(in scrollView: UIScrollView) -> Int`

When there are additional arguments:
- Base name = source type alone; first argument unlabeled.
  - `func tableView(_ tableView: UITableView, willDisplayCell cell: UITableViewCell, forRowAt indexPath: IndexPath)`

## 2.11 Argument labels

- **Omit labels when arguments cannot be meaningfully distinguished:** `min(x, y)`, `zip(a, b)`.
- **Omit the first label in value-preserving type conversions:** `Int64(someUInt32)`. For *narrowing* conversions, label the argument: `UInt32(truncating: source)`, `UInt32(saturating: source)`.
- **Omit the first label when the argument is part of a grammatical phrase:** `x.addSubview(y)` (the verb absorbs the role).
- **Label the first argument when it starts a prepositional phrase:** `x.removeBoxes(havingLength: 12)`.
- **Label all other arguments.**

## 2.12 Project-specific type prefix

Use a project-specific type prefix on first-party types. Apple's modern Swift-native frameworks (SwiftUI, Combine, Concurrency, Observation) deliberately dropped prefixes, but they sit at the module boundary, where module namespacing alone is enough. **Inside an application module**, which imports many libraries and adds many local types, a prefix is the most defensive way to prevent collisions with future Swift stdlib additions. (`Result`, `Task`, `MainActor`, `Sendable`, `Observable`, `Predicate`, `Duration`, `Regex` were all added in recent Swift releases.)

**Each project follows its own established prefix format.** Find it in the project-context report (swift-ios `references/project-context.md`) under `## Resolved Style → Type prefix`. If none is configured, prefix enforcement is disabled for that project. The point is *consistency within the codebase*, not the specific letters.

```swift
// ✅ Project with "AB" prefix configured
final class ABListingCardView: UIView { }
struct ABSummaryData { }
enum ABLeadTab: CaseIterable { }
final class ABPaymentService { }

// ✅ Project with no prefix configured — no prefix required
final class FeedViewController: UIViewController { }
```

The prefix applies uniformly to first-party types: classes, structs, enums, protocols, typealiases. It does **not** apply to:
- Apple framework types (`UIView`, `URLSession`), which the framework's module namespaces.
- Standard library types (`Int`, `String`, `Result`).
- Properties, methods, variables — only types get the prefix.

**No sub-module exception.** Even greenfield SwiftUI sub-modules, internal Swift Packages, and DSL targets use the project's prefix. The visual cost (`LSText` next to `Text`) is real but acceptable; collision protection stays uniform across the codebase.

**The prefix applies at declaration time only.** When extending or referring to an existing type, use its existing name; never add the prefix retroactively. If the codebase has `User`, write `extension User { }`; if it has `LSUser`, write `extension LSUser { }`.

## 2.13 Avoid abbreviations

Spell words out: abbreviations save keystrokes but cost every future reader.

```swift
// ✅
let viewController = UIViewController()
let viewModel = ProfileViewModel()
let navigationController = self.navigationController
let button = UIButton()

// ❌
let vc = UIViewController()
let vm = ProfileViewModel()
let nav = self.navigationController
let btn = UIButton()
```

**Permitted abbreviations** — universally understood acronyms clearer than their spelled-out form. Case them as acronyms (§2.1: `urlSession` / `URLSession`, never `UrlSession`).

- **General**: `url`, `id`, `html`, `api`, `json`, `xml`, `uuid`
- **File formats**: `csv`, `tsv`, `pdf`
- **Networking**: `ip`, `dns`, `tcp`, `udp`, `ssl`, `tls`
- **Other widely recognized acronyms** in your codebase's domain, when unambiguous and used consistently by the team.

If in doubt, spell it out: writing `viewController` over `vc` costs one second; every reader expanding `vc` for the life of the file costs far more.

## 2.14 No "Optional" in optional names

```swift
// ✅
var subview: UIView?

// ❌
var optionalSubview: UIView?
var maybeSubview: UIView?
```

## 2.15 Static/class properties returning the declaring type

Don't repeat the type name in the property.

```swift
// ✅
public class UIColor {
    public class var red: UIColor { ... }
}

// ❌
public class UIColor {
    public class var redColor: UIColor { ... }
}
```

## 2.16 Nested types — domain nouns over generic suffixes

Name nested enums after what they represent. Avoid vague suffixes like `Kind` or `Info` when a more specific noun exists; `-Type` is acceptable only when "type" is the domain concept (e.g., `MIMEType`, `MediaType`).

```swift
// ✅
private enum LeadTab: CaseIterable { ... }
private enum PaymentMethod { ... }
private enum MediaType { ... }

// ❌
private enum SectionKind { ... }    // → DashboardSection
private enum ItemInfo { ... }       // → ItemSummary or ItemDetail
```

## 2.17 Closure parameters — avoid shadowing; mark unused with `_`

```swift
// ✅
observer = center.addObserver(...) { [weak self] _ in
    self?.handleUpdate()
}

func tabIndex(for tab: LeadTab) -> Int? {
    LeadTab.allCases.filter { kind in ... }   // distinct from outer `tab`
}

// ❌
observer = center.addObserver(...) { [weak self] (notification) in   // unused, not marked
}
func tabIndex(for tab: LeadTab) -> Int? {
    LeadTab.allCases.filter { tab in ... }   // shadows outer `tab`
}
```
