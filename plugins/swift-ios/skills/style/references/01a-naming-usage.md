# 2. Naming — Usage

> Apple's API Design Guidelines provide the naming *philosophy*; this section adds concrete formatting and prefix rules. The Foundations in [`../SKILL.md`](../SKILL.md) (clarity at point of use, clarity over brevity) sit above every rule here.

> §2.1–2.9 are here; §2.10–2.17 (delegate methods, argument labels, type prefix, abbreviations, optional and nested names, closure parameters) are in `01b-naming-declarations.md`.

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

## 2.1 Case conventions

- `UpperCamelCase` for types and protocols.
- `lowerCamelCase` for everything else: variables, functions, properties, enum cases, global constants.
- **Exception — Swift Testing test names.** Drop XCTest's `test` prefix; `@Test` marks the function. A single-word name stays `lowerCamelCase` (`func ignition()`). A multi-word name that reads like a sentence is a sentence-case raw identifier: ``func `Engine does not stall`()``. Raw identifiers are for `@Test` functions only; the bundled SwiftLint config exempts names containing a space from `identifier_name` for this reason.
- Acronyms are *all* uppercase or *all* lowercase, never mixed: `userSMTPServer` or `userSmtpServer`, never `userSMTPserver`. Lowercased in the middle: `utf8Bytes`. Uppercased at the start of a type: `URLSession`.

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
- Identifiers are 7-bit ASCII by default; Unicode only when the symbol has clear domain meaning (e.g., `Δx` in math code).

## 2.3 Promote clear usage

**Include all words needed to avoid ambiguity at the call site.** If two methods could both fit the same call, their names must distinguish them.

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

**Omit needless words.** Drop words whose meaning the type system or context already conveys.

```swift
// ✅
public mutating func remove(_ member: Element)
allViews.remove(cancelButton)

// ❌
public mutating func removeElement(_ member: Element)
allViews.removeElement(cancelButton)   // "Element" is redundant
```

**Name parameters by role, not by type.** A name for the parameter's purpose reads better than one for its constraint.

```swift
// ✅
func restock(from supplier: WidgetFactory)
var greeting = "Hello"

// ❌
func restock(from widgetFactory: WidgetFactory)
var string = "Hello"
```

**Compensate for weak type information.** When a parameter type says little (`Any`, `NSObject`, `Int`, `String`), prepend a noun describing the role.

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

Boolean properties and methods read as assertions: begin them with `is`, `has`, `should`, or use a verb like `contains`/`intersects`.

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

When a method has both a mutating and a nonmutating form:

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
