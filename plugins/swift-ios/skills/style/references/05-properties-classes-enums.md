# 7. Properties, 8. Classes, Structs, Enums

> §7 covers how properties differ from methods and from each other. §8 covers choosing and composing types.

# 7. Properties

## Contents

- 7.1 Read-only computed properties — omit `get`
- 7.2 Computed property over zero-argument no-side-effect method
- 7.3 Computed property over `didSet` for trivial derivations
- 7.4 Non-O(1) work is a method, not a computed property
- 7.5 Local variables declared close to first use
- 8.1 Default to `struct`
- 8.2 Always mark concrete classes `final`
- 8.3 Prefer struct memberwise init when public access isn't needed
- 8.4 Initializer parameter naming
- 8.5 Initializer call syntax
- 8.6 Nesting and namespacing
- 8.7 Pattern matching
- 8.8 Tuple patterns — unlabeled left-hand side
- 8.9 No custom operator overloads with non-natural meaning
- 8.10 Trapping vs. masking arithmetic

## 7.1 Read-only computed properties — omit `get`

```swift
// ✅
var diameter: Double {
    radius * 2
}

// ❌
var diameter: Double {
    get { radius * 2 }
}
```

## 7.2 Computed property over zero-argument no-side-effect method

Prefer a computed property to a method with no parameters, no side effects, and O(1) cost.

```swift
// ✅
extension Path {
    var homeFolderPath: Path { ... }
}

// ❌
extension Path {
    func homeFolderPath() -> Path { ... }
}
```

## 7.3 Computed property over `didSet` for trivial derivations

If a property only derives from other stored state, make it computed; it can never go stale.

```swift
// ✅
private var availableTabs: [LeadTab] {
    guard let summaryData else { return [] }
    return LeadTab.allCases.filter { ... }
}

// ❌ — caching for a 3-element filter doesn't pay for itself
private var summaryData: SummaryData? {
    didSet { availableTabs = LeadTab.allCases.filter { ... } }
}
private var availableTabs: [LeadTab] = []
```

Reserve `didSet` for genuinely expensive derived state or side effects on change (analytics, layout invalidation).

## 7.4 Non-O(1) work is a method, not a computed property

Callers assume property access is cheap (§7.2). When the work is O(n) or worse, use a method whose name says it computes something (`countDistinctElements()`), not a computed property with a complexity note.

## 7.5 Local variables declared close to first use

Declare each local at its first use to keep its scope minimal; don't pre-declare locals at the top of a method "C-style."

---

# 8. Classes, Structs, Enums

## 8.1 Default to `struct`

Use `class` only when you need:
- Reference semantics or identity.
- A `deinit` lifecycle.
- `AnyObject` conformance.
- An inheritance hierarchy.

| Use `struct` | Use `class` |
|---|---|
| Value semantics | Reference semantics / identity |
| Interchangeable instances | Lifecycle management (`deinit`) |
| No `AnyObject` needed | `AnyObject` required |
| `Codable`/`Equatable`/`Hashable` synthesis | Inheritance hierarchy |

## 8.2 Always mark concrete classes `final`

Mark the class `final` unless inheritance is explicitly part of the design; this prevents accidental subclassing and enables compiler optimizations.

```swift
// ✅
final class UserProfileViewController: UIViewController { }

// ❌
class UserProfileViewController: UIViewController { }
```

Likewise mark methods and properties in non-final classes `final` if subclasses shouldn't override them.

## 8.3 Prefer struct memberwise init when public access isn't needed

For a `struct` that needs no `public` initializer, use the synthesized memberwise initializer, not a redundant explicit one.

**Exception — SwiftUI views with `@State` on the iOS 27 SDK.** `@State` became a macro, and the compiler no longer synthesizes the *private* memberwise initializer for a view with `@State` whose memberwise-init members are all `private`. Write it explicitly; it isn't redundant.

## 8.4 Initializer parameter naming

Initializer parameters assigned directly to stored properties share the property's name; disambiguate with `self.`.

```swift
// ✅
public init(name: String, phoneNumber: String) {
    self.name = name
    self.phoneNumber = phoneNumber
}
```

## 8.5 Initializer call syntax

Call `MyType(arguments)`, never `MyType.init(arguments)`, except on a metatype variable.

```swift
// ✅
let x = MyType(arguments)

let typeRef = lookupType(context)
let y = typeRef.init(arguments)               // metatype dispatch, .init required

// ❌
let x = MyType.init(arguments)
let k = Kilometers(integerLiteral: 10)        // use literal syntax: let k: Kilometers = 10
```

## 8.6 Nesting and namespacing

Use type nesting for scoped relationships rather than naming conventions.

```swift
// ✅
class Parser {
    enum Error: Swift.Error {
        case invalidToken(String)
        case unexpectedEOF
    }
}

// Catches as `Parser.Error`

// ❌
enum ParserError: Swift.Error { ... }   // disconnected by name only
```

Use case-less enums for related constants — see §5.7.

## 8.7 Pattern matching

`let` and `var` go before each individual element, not in front of the whole pattern.

```swift
// ✅
switch DataPoint.labeled("hello", 100) {
case .labeled(let label, let value):
    // ...
}

// ❌ — unexpected variable shadowing if any of the bound names already exist
switch DataPoint.labeled("hello", 100) {
case let .labeled(label, value):
    // ...
}
```

Omit labels on associated values when binding to same-name variables:

```swift
enum BinaryTree<Element> {
    indirect case subtree(left: BinaryTree, right: BinaryTree)
    case leaf(Element)
}

switch treeNode {
case .subtree(let left, let right):    // labels omitted
    // ...
}
```

## 8.8 Tuple patterns — unlabeled left-hand side

```swift
// ✅
let (a, b) = (y: 4, x: 5.0)

// ❌ — labels on left look like type annotations
let (x: a, y: b) = (y: 4, x: 5.0)
```

## 8.9 No custom operator overloads with non-natural meaning

Overload an operator only when it is semantically equivalent to existing standard-library uses (`Equatable`, arithmetic on numeric-like types). Don't define `*` for ad-hoc DSLs (e.g., regex composition). Wrap third-party non-natural operators in named methods.

## 8.10 Trapping vs. masking arithmetic

Use default arithmetic (`+`, `-`, `*`, `<<`, `>>`), which traps on overflow. Masking operators (`&+`, `&-`, etc.) are only for modular-arithmetic domains (cryptography, hashing, big integers), inside a function or property whose name makes that domain clear.

```swift
// ✅
let newBalance = oldBalance + recentTransaction       // trapping: protect against silent corruption

var hashValue: Int {
    foo.hashValue &+ 31 &* bar.hashValue              // masking: modular arithmetic by design
}
```
