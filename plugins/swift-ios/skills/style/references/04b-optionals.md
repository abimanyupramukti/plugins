# 6. Optionals

> §6 covers what to do when something might be nil. Force operators (§6.1) is one of the most-cited rules — it's the strict policy that touches `!`, `try!`, `as!`, and `T!` (IUO). Declarations and types are §5, in `04a-types.md`.

## Contents

- 6.1 Force operators are forbidden, with one structural exception
- 6.2 Implicitly unwrapped optionals (`T!`) — `@IBOutlet` only
- 6.3 Nil checks — compare to `nil`, don't pattern-match
- 6.4 Optional binding — shadow the original name
- 6.5 Lazy initialization for deferred / `self`-dependent setup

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
