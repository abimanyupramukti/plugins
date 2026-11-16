# 5. Types & Type Inference

> §5 covers what to declare. What to do when something might be nil is §6, in `04b-optionals.md`.

## Contents

- 5.1 Prefer Swift native types
- 5.2 Prefer `let` over `var`
- 5.3 Type inference — omit redundant annotations
- 5.4 Numeric type coercion
- 5.5 Syntactic sugar — use shorthand
- 5.6 `Void`
- 5.7 Constants — `static let` on case-less enums for namespacing
- 5.8 One variable per `let`/`var`

## 5.1 Prefer Swift native types

Use Swift's native types unless bridging to Objective-C requires otherwise.

```swift
// ✅
let width = 120.0          // Double
let count = 42              // Int

// ❌
let width: NSNumber = 120.0
let count: NSNumber = 42
```

Use `CGFloat` only in drawing/layout code where it minimizes conversions.

## 5.2 Prefer `let` over `var`

Default to `let`. Only switch to `var` when mutation is genuinely required.

## 5.3 Type inference — omit redundant annotations

```swift
// ✅
view.backgroundColor = .red
let view = UIView(frame: .zero)
let message = "Click the button"

// ❌
view.backgroundColor = UIColor.red
let view: UIView = UIView(frame: CGRect.zero)
let message: String = "Click the button"
```

**Specify the type when:**
- The literal would default to the wrong type: `let maxWidth: CGFloat = 106.5`.
- The collection is empty: `var names: [String] = []`.
- Precision matters: `let count: Int32 = 50`.
- The compiler can't infer (chained generic methods).

## 5.4 Numeric type coercion

When a literal needs to initialize a non-default type, prefer `as` coercion over initializer syntax. Initializer syntax can fail confusingly when the literal doesn't fit the default type.

```swift
// ✅
let x = 50 as Int32
let big: UInt64 = 0x8000_0000_0000_0000

// ❌
let x = Int32(50)                                    // OK but verbose
let big = UInt64(0x8000_0000_0000_0000)              // tries Int first, fails
let c = Character("a")                                // creates String, then extracts
```

## 5.5 Syntactic sugar — use shorthand

```swift
// ✅
var names: [String] = []
var scores: [String: Int] = [:]
var selectedTag: Int?

// ❌
var names: Array<String> = []
var scores: Dictionary<String, Int> = [:]
var selectedTag: Optional<Int> = nil
```

The long forms are permitted only when the compiler explicitly requires them.

## 5.6 `Void`

- **Function declarations:** omit the return type when it's `Void`. Write `func reset()`, not `func reset() -> Void`.
- **Closure types and typealiases:** write `-> Void` (never `-> ()`).
- **Empty argument lists:** always `()`. Never `Void` for input.

```swift
// ✅
func reset() {
    counter = 0
}

typealias Completion = (Result<Data, Error>) -> Void
var onUpdate: (() -> Void)?

// ❌
func reset() -> Void { ... }
typealias Completion = (Result<Data, Error>) -> ()
```

## 5.7 Constants — `static let` on case-less enums for namespacing

Group related constants in a case-less `enum` (impossible to instantiate, no boilerplate needed).

Every number in a type's code other than `0` and `1` is a `static let` in that type's `private enum Constant`, named for what it represents: spacing, sizes, radii, durations, line counts, and SwiftUI modifier arguments (`VStack(spacing: Constant.rowSpacing)`). Two kinds of number stay out of `Constant` because they shouldn't be fixed: a font size becomes a text style (`.body`, `.headline`) or the design-system font, and a status-bar, navigation-bar, tab-bar, or home-indicator offset becomes a constraint to the safe area.

Within a constants enum, create a nested case-less enum for any logical scope that has 3+ related constants. A scope can be a visual sub-component, animation group, image asset family, formatter group, or any other cohesive design/behavior area. Keep one or two scoped constants flat with semantic names unless a local convention already groups that scope. When a scope grows to 3+, move all of that scope's constants into the nested enum in the same change — don't leave some flat and some nested.

Once nested, drop redundant prefixes from leaf names — the enum name already disambiguates (`Card.cornerRadius`, not `Card.cardCornerRadius`). Keep a qualifier when it distinguishes two real values, e.g. `Card.topCornerRadius` if a card has both a base corner radius and a header-only top radius.

```swift
// ✅
enum Math {
    static let e = 2.718281828459045
    static let phi = 1.618033988749895
}

enum LayoutConstants {
    static let cardCornerRadius: CGFloat = 12
    static let interItemSpacing: CGFloat = 8
}

private enum Constant {
    static let titleFont: UIFont = DesignSystem.demiBold(16)
    static let tagCornerRadius: CGFloat = 4
    static let tagHorizontalInset: CGFloat = 8

    enum Card {
        static let cornerRadius: CGFloat = 12
        static let shadowRadius: CGFloat = 8
        static let contentInset: CGFloat = 16
    }
}

// ❌ — global constants pollute the module namespace
let MATH_E = 2.718281828459045
```

## 5.8 One variable per `let`/`var`

Each declaration introduces one variable. Tuple destructuring is the only exception.

```swift
// ✅
var a = 5
var b = 10
let (quotient, remainder) = divide(100, 9)

// ❌
var a = 5, b = 10
var x: Int, y: Int
```
