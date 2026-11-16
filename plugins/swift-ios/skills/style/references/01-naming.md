# 2. Naming

> Apple's API Design Guidelines provide the naming *philosophy*; this section combines them with concrete formatting and prefix rules. The Foundations section in [`../SKILL.md`](../SKILL.md) — clarity at point of use, clarity over brevity — sits above every rule here.

## Contents

- 2.1 Case conventions
- 2.2 Language
- 2.3 Promote clear usage
- 2.4 Strive for fluent usage
- 2.5 Booleans — use auxiliary verbs
- 2.6 Mutating vs. nonmutating pairs
- 2.7 Factory methods begin with `make`
- 2.8 Protocol naming
- 2.9 Generics — descriptive names; single letters only when meaningless
- 2.10 Delegate methods
- 2.11 Argument labels
- 2.12 Project-specific type prefix
- 2.13 Avoid abbreviations
- 2.14 No "Optional" in optional names
- 2.15 Static/class properties returning the declaring type
- 2.16 Nested types — domain nouns over generic suffixes
- 2.17 Closure parameters — avoid shadowing; mark unused with `_`

## 2.1 Case conventions

- `UpperCamelCase` for types and protocols.
- `lowerCamelCase` for everything else: variables, functions, properties, enum cases, global constants.
- **Exception — Swift Testing test names.** Drop XCTest's `test` prefix; `@Test` marks the function. A single-word name stays `lowerCamelCase` (`func ignition()`). A multi-word name that reads like a sentence is a sentence-case raw identifier: ``func `Engine does not stall`()``. Raw identifiers are for `@Test` functions only. The bundled SwiftLint config exempts names containing a space from `identifier_name` for this reason.
- Apply uniform casing to acronyms — they're either *all* uppercase or *all* lowercase, never mixed: `userSMTPServer` or `userSmtpServer`, never `userSMTPserver`. Lowercased in the middle: `utf8Bytes`. Uppercased at the start of a type: `URLSession`.

```swift
// ✅
let secondsPerMinute = 60
var isRepresentableAsASCII: Bool
struct URLSession { }

// ❌
let kSecondsPerMinute = 60          // no Hungarian notation
let SECONDS_PER_MINUTE = 60         // no SCREAMING_SNAKE_CASE
let TopMargin: CGFloat = 10         // no UpperCamelCase for constants
```

## 2.2 Language

- US English only: `color`, not `colour`. `initialize`, not `initialise`.
- Identifiers contain only 7-bit ASCII characters by default. Unicode identifiers are allowed only when the symbol has clear domain meaning (e.g., `Δx` in math code).

## 2.3 Promote clear usage

**Include all words needed to avoid ambiguity at the call site.** If two methods could both make sense for the same call, the names must distinguish them.

```swift
// ✅ — `at:` distinguishes positional removal from value removal
extension List {
    public mutating func remove(at position: Index) -> Element
}

// ❌ — ambiguous when reading `employees.remove(x)`: index or value?
extension List {
    public mutating func remove(_ position: Index) -> Element
}
```

**Omit needless words.** Drop words whose meaning is already conveyed by the type system or context.

```swift
// ✅
public mutating func remove(_ member: Element)
allViews.remove(cancelButton)

// ❌
public mutating func removeElement(_ member: Element)
allViews.removeElement(cancelButton)   // "Element" is redundant
```

**Name parameters by role, not by type.** A parameter named after its semantic purpose reads better than one named after its constraint.

```swift
// ✅
func restock(from supplier: WidgetFactory)
var greeting = "Hello"

// ❌
func restock(from widgetFactory: WidgetFactory)
var string = "Hello"
```

**Compensate for weak type information.** When a parameter type carries little semantic meaning (`Any`, `NSObject`, `Int`, `String`), prepend a noun that describes the role.

```swift
// ✅
func addObserver(_ observer: NSObject, forKeyPath path: String)
grid.addObserver(self, forKeyPath: "selection")

// ❌ — what does the String mean?
func add(_ observer: NSObject, for keyPath: String)
grid.add(self, for: "selection")
```

## 2.4 Strive for fluent usage

Method names should form grammatical English phrases at the call site.

```swift
// ✅
x.insert(y, at: z)              // "x, insert y at z"
x.subviews(havingColor: y)      // "x's subviews having color y"
x.capitalizingNouns()           // "x capitalizing nouns"

// ❌
x.insert(y, position: z)        // not grammatical
x.subviews(color: y)            // unclear relationship
x.nounCapitalize()              // not grammatical
```

## 2.5 Booleans — use auxiliary verbs

Boolean properties and methods read as assertions. Begin them with `is`, `has`, `should`, or use a verb like `contains`/`intersects`.

```swift
// ✅
var isFilled: Bool
var hasRoaming: Bool
func intersects(_ other: Line) -> Bool

// ❌
var filled: Bool
var roaming: Bool
func intersection(_ other: Line) -> Bool   // sounds like it returns a value
```

## 2.6 Mutating vs. nonmutating pairs

When a method has both a mutating and a nonmutating form, use the conventions:

| Operation type | Mutating | Nonmutating |
|---|---|---|
| Verb-based | imperative: `sort()`, `append(x)` | past participle (preferred) or present participle: `sorted()`, `appending(x)`, `strippingNewlines()` |
| Noun-based | `formUnion(z)` | `union(z)` |

```swift
// ✅
x.sort()
let y = x.sorted()

x.append(item)
let y = x.appending(item)

x.formUnion(z)
let y = x.union(z)

// ❌
x.sort()
let y = x.sortedArray()

x.makeUnion(z)
```

## 2.7 Factory methods begin with `make`

```swift
// ✅
let iterator = collection.makeIterator()

// ❌
let iterator = collection.iterator()
```

## 2.8 Protocol naming

- Protocols describing **what something is** are nouns: `Collection`, `Sequence`.
- Protocols describing **a capability** end in `-able`, `-ible`, or `-ing`: `Equatable`, `ProgressReporting`.
- When an associated type collides with the protocol name, append `Protocol` to the protocol: `IteratorProtocol` (associated type is `Iterator`).

## 2.9 Generics — descriptive names; single letters only when meaningless

```swift
// ✅
struct Stack<Element> { }
func index<Elements: Collection, Element>(of: Element, in: Elements) -> Elements.Index

// ✅ — single letter is fine when the type has no meaningful relationship
func swap<T>(_ a: inout T, _ b: inout T)

// ❌ — single letter when the type has a clear role
struct Stack<T> { }   // → Element
```

## 2.10 Delegate methods

The first parameter of every delegate method is the source object, **unlabeled**. This matches UIKit (`tableView(_:didSelectRowAt:)`) and lets one delegate handle multiple instances.

When the source is the only argument:
- Returns `Void`: base name = source type + indicative verb. Argument unlabeled.
  - `func scrollViewDidBeginScrolling(_ scrollView: UIScrollView)`
- Returns `Bool`: base name = source type + indicative/conditional verb. Argument unlabeled.
  - `func scrollViewShouldScrollToTop(_ scrollView: UIScrollView) -> Bool`
- Returns other value: base name is a noun phrase; argument labeled with a preposition.
  - `func numberOfSections(in scrollView: UIScrollView) -> Int`

When there are additional arguments:
- Base name = source type alone. First argument unlabeled.
  - `func tableView(_ tableView: UITableView, willDisplayCell cell: UITableViewCell, forRowAt indexPath: IndexPath)`

## 2.11 Argument labels

- **Omit labels when arguments cannot be meaningfully distinguished:** `min(x, y)`, `zip(a, b)`.
- **Omit the first label in value-preserving type conversions:** `Int64(someUInt32)`. For *narrowing* conversions, label the argument: `UInt32(truncating: source)`, `UInt32(saturating: source)`.
- **Omit the first label when the argument is part of a grammatical phrase:** `x.addSubview(y)` (the verb absorbs the role).
- **Label first argument when it starts a prepositional phrase:** `x.removeBoxes(havingLength: 12)`.
- **Label all other arguments.**

## 2.12 Project-specific type prefix

Use a project-specific type prefix on first-party types. Apple's modern Swift-native frameworks (SwiftUI, Combine, Concurrency, Observation) deliberately dropped prefixes — but those frameworks operate at the Swift module boundary, where module namespacing alone is enough. **Inside an application module**, where the same module imports many libraries and adds many local types, a prefix is the most defensive way to prevent collisions with future Swift stdlib additions. (`Result`, `Task`, `MainActor`, `Sendable`, `Observable`, `Predicate`, `Duration`, `Regex` have all been added in recent Swift releases.)

**Each project follows its own established prefix format.** Discover the current project's prefix via the project-context report (swift-ios `references/project-context.md`) — check `## Resolved Style → Type prefix`. If no prefix is configured, prefix enforcement is disabled for that project. The point is *consistency within the codebase*, not the specific letters.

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
- Apple framework types (`UIView`, `URLSession`) — those are imported and namespaced by the framework's module.
- Standard library types (`Int`, `String`, `Result`).
- Properties, methods, variables — only types get the prefix.

**No sub-module exception.** Even greenfield SwiftUI sub-modules, internal Swift Packages, and DSL targets use the project's prefix. Visual cost (`NNText` next to `Text`) is real but acceptable; the structural collision protection is uniform across the codebase.

**Prefix applies at declaration time only.** When extending or referring to an existing type, use whatever name that type already has — don't add the prefix retroactively. If the codebase has `User`, extend it as `extension User { }`; if it has `NNUser`, extend it as `extension NNUser { }`.

## 2.13 Avoid abbreviations

Spell words out. Abbreviated names save a few keystrokes but cost readability for every future reader.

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

**Permitted abbreviations** — universally understood acronyms whose abbreviated form is clearer than the spelled-out form. Treat them as acronyms for casing (uniform-case rule, §2.1: `urlSession` / `URLSession`, never `UrlSession`).

- **General**: `url`, `id`, `html`, `api`, `json`, `xml`, `uuid`
- **File formats**: `csv`, `tsv`, `pdf`
- **Networking**: `ip`, `dns`, `tcp`, `udp`, `ssl`, `tls`
- **Other widely-recognized acronyms** in your codebase's domain are also acceptable when the abbreviated form is unambiguous and the team uses it consistently.

If in doubt, spell the word out. The cost of writing `viewController` over `vc` is one second; the cost of every reader having to mentally expand `vc` for the lifetime of the file is much greater.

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

Name nested enums after what they represent. Avoid vague suffixes like `Kind` or `Info` when a more specific noun exists. The `-Type` suffix is acceptable only when "type" is genuinely the domain concept (e.g., `MIMEType`, `MediaType`).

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
