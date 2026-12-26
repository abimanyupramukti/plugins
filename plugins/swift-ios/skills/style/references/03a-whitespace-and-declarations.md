# 4. Formatting — Whitespace & Declarations

> §4.1–4.10 of the Swift Style Guide: indentation, line length, brace style, whitespace, alignment, parentheses, and multi-line declaration wrapping. For statement formatting (§4.11–4.17) see `03b-statements.md`; for literals and attributes (§4.18–4.21), `03c-literals-and-attributes.md`.
>
> Most of these rules are mechanical; let your formatter enforce them (`swift-format` and SwiftLint cover ~90%). This file documents the rules that apply.
>
> See [`10-uikit-and-tooling.md`](10-uikit-and-tooling.md) §17 for SwiftLint and `swift-format` configuration aligned with these rules.

## Contents

- [4.1 Indentation](#41-indentation)
- [4.2 Line length](#42-line-length)
- [4.3 Braces — K&R style](#43-braces--kr-style)
- [4.4 Semicolons](#44-semicolons)
- [4.5 One statement per line](#45-one-statement-per-line)
- [4.6 Colons](#46-colons)
- [4.7 Horizontal whitespace](#47-horizontal-whitespace)
- [4.8 Horizontal alignment is forbidden in declarations](#48-horizontal-alignment-is-forbidden-in-declarations)
- [4.9 Parentheses — omit around top-level conditions](#49-parentheses--omit-around-top-level-conditions)
- [4.10 Multi-line function declarations and calls](#410-multi-line-function-declarations-and-calls)
- [4.10.1 Multi-line type inheritance and conformance lists](#4101-multi-line-type-inheritance-and-conformance-lists)
- [4.10.2 Multi-line `for-in-where`](#4102-multi-line-for-in-where)

→ §4.11–4.21 (collections, switch, enum cases, guard/if-let, closures, strings, numerics, attributes) are in `03b-statements.md` (§4.11–4.17) and `03c-literals-and-attributes.md` (§4.18–4.21)

## 4.1 Indentation

The project's indentation; four (4) spaces when it sets none. No tabs, unless the project indents with them.

## 4.2 Line length

The project's limit; **100 characters** when it sets none. Configure Xcode's page guide and SwiftLint accordingly.

**Migration note.** Lowering a codebase's line limit produces a reflow diff: many delegate signatures, generic constraints, and chained method calls may need wrapping. Recommend running `swift-format --in-place` (or SwiftLint's `--fix`) in a single isolated commit so reviewers can skip the mechanical reformat and focus on the semantic changes. Some declarations may need manual restructuring (e.g., breaking long type-inheritance lists across lines, see §4.10).

**Exceptions** (still try to break, but allowed when unavoidable):
- Long URLs in comments.
- Import statements (never wrapped).
- Generated code.

## 4.3 Braces — K&R style

- Opening brace on the same line as the declaration or statement.
- Line break after the opening brace, except: single-statement closures with signatures fitting on one line; single-statement blocks; empty blocks (`{}`).
- Line break before the closing brace, except in single-statement or empty blocks.
- `else`, `catch`, etc. on the same line as the preceding `}`: `} else {`, `} catch {`.

```swift
// ✅
if user.isHappy {
    // ...
} else {
    // ...
}

// ❌
if user.isHappy
{
    // ...
}
else
{
    // ...
}
```

## 4.4 Semicolons

Forbidden. Even to end a statement. Even to combine two statements on a line.

## 4.5 One statement per line

Exception: a line may end with a brace-block containing zero or one statement.

```swift
// ✅
guard let value = value else { return 0 }
defer { file.close() }
var someProperty: Int { otherObject.property }
```

## 4.6 Colons

- No space before, one space after for type annotations and dictionary types.
- Space on both sides of `:` in ternary `? :`.
- Empty dictionary literal: `[:]` (no spaces).

```swift
let dict: [String: Int] = [:]
class MyClass: BaseClass { }
let value = condition ? a : b
```

## 4.7 Horizontal whitespace

- Swift conditions take no parentheses (see §4.9), so the space-before-`(` rule applies only to calls: `foo(bar)`, never `foo (bar)`.
- Single space around binary and ternary operators: `a + b`, `a == b`, `a ? b : c`.
- Single space around `=` in assignment, initialization, default values.
- Single space around `->` in return types.
- Single space after `&` in protocol composition: `Hashable & Encodable`.
- **No space** around `.` for member access.
- **No space** around `..<` and `...` range operators.
- Space after `,` in lists; never before.
- At least two spaces before `//` for end-of-line comments; exactly one space after `//`.
- No trailing whitespace at end of any line.

## 4.8 Horizontal alignment is forbidden in declarations

Don't column-align identifiers, types, or `=` signs across declarations: it's a maintenance trap, since every rename realigns everything.

**Scope:** declarations only. Control-flow continuations (`guard`, `if let`) follow §4.14.

```swift
// ❌
struct Account {
    var name        : String
    var phoneNumber : String
    var emailAddress: String
}

// ✅
struct Account {
    var name: String
    var phoneNumber: String
    var emailAddress: String
}
```

**Exception:** genuinely tabular data (e.g., a lookup table of constants).

## 4.9 Parentheses — omit around top-level conditions

Swift doesn't require parentheses around `if`, `guard`, `while`, or `switch` conditions; drop them.

```swift
// ✅
if selectedTag != nil { ... }
guard user.isActive else { return }
while index < items.count { ... }

// ❌
if (selectedTag != nil) { ... }
guard (user.isActive) else { return }
```

Use parentheses to group sub-expressions where operator precedence is non-obvious.

## 4.10 Multi-line function declarations and calls

When a signature or call exceeds the line limit, put each argument on its own line indented +4 (one indent level), with the closing parenthesis on a new line at the original indent.

```swift
// ✅ — declaration
public func index<Elements: Collection, Element>(
    of element: Element,
    in collection: Elements
) -> Elements.Index? where Elements.Element == Element, Element: Equatable {
    // ...
}

// ✅ — call
let user = try await getUser(
    for: userID,
    on: connection
)

// ❌ — argument-aligned (alignment is forbidden)
let user = try await getUser(for: userID,
                              on: connection)
```

## 4.10.1 Multi-line type inheritance and conformance lists

When a type's inheritance list (superclass + protocols) exceeds the line, break after the colon and put each conformance on its own line indented +4. The opening brace goes on its own line, aligned with the type keyword.

```swift
// ✅
final class FeedCoordinator:
    UIViewController,
    UICollectionViewDataSource,
    UICollectionViewDelegate,
    SearchResultsObserver
{
    // ...
}

// ✅ — fits on one line, keep it there
final class HomeViewController: UIViewController { }
```

## 4.10.2 Multi-line `for-in-where`

When a `for-in-where` clause is too long for one line, break before `where` and indent it +4.

```swift
// ✅
for listing in nearbyListings
    where listing.isAvailable && listing.matchesFilter(activeFilter) {
    process(listing)
}
```
