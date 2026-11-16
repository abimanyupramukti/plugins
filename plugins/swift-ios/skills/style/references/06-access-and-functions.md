# 9. Access Control, 10. Functions, Methods & Closures

> §9 includes §9.4 — the **red-flag rule** about not loosening access modifiers during refactors. This is one of the most-cited rules during code review.

# 9. Access Control

## Contents

- 9.1 Use the most restrictive level that works
- 9.2 Apply access modifiers per-member, not on extensions
- 9.3 Access control as leading specifier
- 9.4 Don't loosen visibility during refactors
- 9.5 Information hiding via access control, not naming conventions
- 10.1 Prefer methods to free functions
- 10.2 Single-line declarations when they fit
- 10.3 Default parameter values for common cases
- 10.4 Avoid overloading on return type only
- 10.5 Prefer `#fileID` for production APIs
- 10.6 No semicolons
- 10.7 Closure expressions
- 10.8 Label tuple members and closure parameters in API signatures

## 9.1 Use the most restrictive level that works

- `private` is the default for implementation details.
- Use `fileprivate` only when scope must extend beyond the type but stay inside the file.
- `internal` is the language default — don't write it explicitly.
- `public` and `open` are for API surface.

```swift
// ✅
final class UserService {
    private let session: URLSession
    private(set) var currentUser: User?

    func fetchUser(id: String) async throws -> User { ... }
}

// ❌ — redundant `internal`
internal class UserService { ... }
```

## 9.2 Apply access modifiers per-member, not on extensions

Don't write `public extension`. Write `extension` and mark each member with the access level it needs.

```swift
// ✅
extension String {
    public var isUppercase: Bool { ... }
    public var isLowercase: Bool { ... }
}

// ❌
public extension String {
    var isUppercase: Bool { ... }
    var isLowercase: Bool { ... }
}
```

## 9.3 Access control as leading specifier

Place access control before other declaration modifiers, including `static`/`class` (`private static`, not `static private`). Attributes (`@IBAction`, `@objc`, …) come before the access modifier. This matches the `modifier_order` sequence enforced by SwiftLint (§17).

```swift
// ✅ — attribute, then access control, then static / other modifiers
@IBAction private func didTap(_ sender: UIButton) { }
private dynamic lazy var fluxCapacitor = ...
private static let configKey = "..."
```

## 9.4 Don't loosen visibility during refactors

> 🚩 **Red-flag rule** — the single most common way invariants get silently broken during a refactor.

If a declaration was `private`, `fileprivate`, or `private(set)` before your edit, **keep that modifier**. Dependency injection goes in the parameter list, not the access level.

```swift
// ✅ — singleton invariant preserved; injection via default param
final class Manager {
    static let shared: Manager = Manager()

    private let dependency: Dependency

    private init(dependency: Dependency = .default) {
        self.dependency = dependency
    }
}

// ❌ — `private` dropped; now any caller can break the singleton
final class Manager {
    static let shared: Manager = Manager()

    private let dependency: Dependency

    init(dependency: Dependency = .default) {
        self.dependency = dependency
    }
}
```

If loosening visibility is genuinely the point of the refactor, do it deliberately and consider a narrower helper (`internal static func makeForTesting(...)`) instead of opening the primary `init`.

## 9.5 Information hiding via access control, not naming conventions

Use `private` to hide. Do not use leading-underscore conventions to imply privacy — they're a holdover from languages without real access control.

---

# 10. Functions, Methods & Closures

## 10.1 Prefer methods to free functions

A method has a natural home: readers see the type it belongs to, greppers find it under its owner. Free functions pollute the global namespace and auto-complete.

Free functions are appropriate only when:
- There's no obvious `self` (`min(x, y, z)`, `zip(a, b)`).
- The function is unconstrained generic (`print(x)`).
- It's an established domain notation (`sin(x)`).

If you're tempted to write a new free function, look hard for a type that should own it first.

```swift
// ✅
extension String {
    var isBlank: Bool { allSatisfy(\.isWhitespace) }
}

// ❌
func isBlank(_ string: String) -> Bool {
    string.allSatisfy(\.isWhitespace)
}
```

## 10.2 Single-line declarations when they fit

```swift
// ✅
func reticulateSplines(_ splines: [Spline]) -> Bool { ... }
```

When the signature wraps, see §4.10.

## 10.3 Default parameter values for common cases

Use default values to collapse a method family into one method. Place defaulted parameters toward the end of the parameter list — undecorated parameters establish the "shape" of the call.

```swift
// ✅
func compare(
    _ other: String,
    options: CompareOptions = [],
    range: Range<Index>? = nil,
    locale: Locale? = nil
) -> ComparisonResult
```

## 10.4 Avoid overloading on return type only

```swift
// ❌
func value() -> Int? { ... }
func value() -> String? { ... }
// Caller has to write `let x: Int? = value()` to disambiguate.
```

## 10.5 Prefer `#fileID` for production APIs

When capturing the calling file in a public API, use `#fileID`: it's smaller and doesn't expose absolute paths. Use `#filePath` only for development helpers.

## 10.6 No semicolons

See §4.4.

## 10.7 Closure expressions

Already covered in §4.16, §4.17. Summary:
- Omit parameter types and parens when inferable.
- Implicit return for single-expression closures.
- Trailing-closure syntax for the final closure parameter.
- Multiple-trailing-closure syntax for functions with more than one closure.
- Mark unused parameters as `_`.

## 10.8 Label tuple members and closure parameters in API signatures

Names in tuple types and closure parameter types appear in documentation and improve clarity — use them.

```swift
// ✅
func reallocate(
    bytes: Int,
    allocate: (_ byteCount: Int) -> UnsafeMutableRawPointer
) -> (reallocated: Bool, capacityChanged: Bool) { ... }
```
