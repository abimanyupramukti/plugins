# 5. Types & Type Inference, 6. Optionals

> §5 covers what to declare; §6 covers what to do when something might be nil. Force operators (§6.1) is one of the most-cited rules — it's the strict policy that touches `!`, `try!`, `as!`, and `T!` (IUO).

# 5. Types & Type Inference

## Contents

- 5.1 Prefer Swift native types
- 5.2 Prefer `let` over `var`
- 5.3 Type inference — omit redundant annotations
- 5.4 Numeric type coercion
- 5.5 Syntactic sugar — use shorthand
- 5.6 `Void`
- 5.7 Constants — `static let` on case-less enums for namespacing
- 5.8 One variable per `let`/`var`
- 6.1 Force operators are forbidden, with one structural exception
- 6.2 Implicitly unwrapped optionals (`T!`) — `@IBOutlet` only
- 6.3 Nil checks — compare to `nil`, don't pattern-match
- 6.4 Optional binding — shadow the original name
- 6.5 Lazy initialization for deferred / `self`-dependent setup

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

---

# 6. Optionals

## 6.1 Force operators are forbidden, with one structural exception

The force operators `!`, `try!`, and `as!` are **forbidden** everywhere except:

- **`@IBOutlet` properties** may be declared as implicitly unwrapped optionals (`UILabel!`). UIKit's lifecycle guarantees outlets are populated before `viewDidLoad` returns; the IBOutlet contract is the established Apple pattern. This is the only structural exception.

**In production code**, use optional binding (`if let`, `guard let`), optional chaining, `do/catch`, or `as?` — never force operators.

**In test code**, use safer alternatives even though the test frameworks allow force operators:
- Optional unwrap: `try #require(value)` in Swift Testing, `try XCTUnwrap(value)` in XCTest — instead of `value!`.
- Throwing call: write the test function `throws` and use plain `try`, instead of `try!`.
- Type cast: `try #require(value as? Type)` in Swift Testing, `try XCTUnwrap(value as? Type)` in XCTest — instead of `value as! Type`.

Use Swift Testing for new tests. In a file that is still XCTest, keep XCTest's API; a file can hold both during migration.

```swift
// ✅ IBOutlet — the only allowed force operator in production
@IBOutlet weak var titleLabel: UILabel!

// ✅ Production — optional binding
if let name = optionalName { ... }
guard let name = optionalName else { return }

// Swift 5.7+ shorthand when names match
if let name { ... }
guard let name else { return }

// Optional chaining for one-shot access
textContainer?.textLabel?.setNeedsDisplay()

// ✅ Production — do/catch and as?
do {
    let regex = try NSRegularExpression(pattern: pattern)
    process(regex)
} catch {
    log.error("invalid regex: \(error)")
}

if let nav = parent as? UINavigationController {
    nav.pushViewController(detail, animated: true)
}

// ✅ Tests (Swift Testing) — #require and throwing test functions
@Test
func `Loaded admin has administrator role`() throws {
    let user = try #require(loadUser())
    let admin = try #require(user as? AdminUser)
    #expect(admin.role == .administrator)
}

// ✅ Tests (XCTest) — XCTUnwrap and throwing test methods
func testLoadUser() throws {
    let user = try XCTUnwrap(loadUser())
    let admin = try XCTUnwrap(user as? AdminUser)
    XCTAssertEqual(admin.role, .administrator)
}

// ❌ Forbidden everywhere
let name = optionalName!
let value = dictionary["key"]!
let regex = try! NSRegularExpression(pattern: "a*b+c?")
let nav = parent as! UINavigationController
```

**Why no exception for "literal-input" `try!`?** The compile-time-safe regex argument (`try! NSRegularExpression(pattern: literal)`) is real but the strict rule is easier to enforce mechanically and removes a category of "I thought it was safe" mistakes. If a literal regex is genuinely compile-time-safe, the cost of writing `do { try ... } catch { fatalError("bug: literal regex must compile") }` is one extra block — and the explicit `fatalError` makes the assumption auditable.

## 6.2 Implicitly unwrapped optionals (`T!`) — `@IBOutlet` only

`T!` properties are inherently unsafe — every access is an implicit force-unwrap that crashes on nil. Permitted **only** for `@IBOutlet` properties (the same structural exception as §6.1).

**For test fixtures** used across test functions, never declare them as `T!`:
- **Swift Testing**: make the suite a `struct` and the fixture a non-optional `let`, initialized in place or in `init()` (which can be `async throws`). Swift Testing creates a fresh suite instance for every test, so this replaces `setUp()`. Use a `final class` or an `actor` only when you need `deinit` for teardown.
- **XCTest**: declare the fixture as optional `T?`, set it in `setUp()`, and unwrap it with `try XCTUnwrap(property)` at the start of each test — or set up the value as a local and pass it to helper methods.

**For ObjC bridging** where an old API has no nullability annotation and returns a notionally non-null value: still use `T?` and `guard let` (or `#require` / `XCTUnwrap` in tests). The cost is one extra unwrap per call site; the safety win is real.

```swift
// ✅ — only acceptable use
@IBOutlet weak var titleLabel: UILabel!

// ❌ — test fixture as IUO
final class FooTests: XCTestCase {
    private var subject: Foo!
    override func setUp() { subject = Foo() }
    func testBar() { subject.bar() }
}

// ✅ Swift Testing — non-optional fixture, one suite instance per test
struct FooTests {
    private let subject = Foo()

    @Test
    func bar() {
        subject.bar()
    }
}

// ✅ XCTest — fixture as optional, unwrap per test
final class FooTests: XCTestCase {
    private var subject: Foo?
    override func setUp() { subject = Foo() }
    func testBar() throws {
        let subject = try XCTUnwrap(self.subject)
        subject.bar()
    }
}

// ❌ — bridging an unannotated ObjC API as IUO
let result: NSData! = legacyAPI.fetchData()

// ✅ — same call, optional unwrap
guard let result = legacyAPI.fetchData() else { return }
```

## 6.3 Nil checks — compare to `nil`, don't pattern-match

When you only need to know whether an optional is non-nil (and don't need the wrapped value), compare to `nil` directly.

```swift
// ✅
if value != nil {
    print("value was not nil")
}

// ❌
if let _ = value {
    print("value was not nil")
}
```

## 6.4 Optional binding — shadow the original name

```swift
// ✅
if let subview = subview { ... }
guard let subview = subview else { return }
if let subview { ... }                          // Swift 5.7+

// ❌
if let unwrappedSubview = optionalSubview { ... }
```

## 6.5 Lazy initialization for deferred / `self`-dependent setup

Use `lazy var` when a property is expensive to construct, depends on `self`, or shouldn't run until first use.

```swift
// ✅
private lazy var locationManager: CLLocationManager = {
    let manager = CLLocationManager()
    manager.delegate = self
    manager.desiredAccuracy = kCLLocationAccuracyBest
    return manager
}()

// ✅ — split with a private factory for clarity
lazy var locationManager = makeLocationManager()
private func makeLocationManager() -> CLLocationManager { ... }

// ❌ — optional + deferred setup is a weaker equivalent of lazy
private var locationManager: CLLocationManager?
private func setUpLocationManager() { ... }
```

`lazy` is not thread-safe and has no per-instance memoization beyond first access. If you need either, pick a different pattern.
