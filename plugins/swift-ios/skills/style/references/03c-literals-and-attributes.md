# 4. Formatting — Literals & Attributes

> Continuation of `03b-statements.md`: string and numeric literals, attributes, and emoji (§4.18–4.21).

## Contents

- 4.18 Multi-line string literals
- 4.18.1 String literal content
- 4.19 Numeric literals
- 4.20 Attributes
- 4.21 No emoji in source

## 4.18 Multi-line string literals

Open `"""` on the assignment line. Indent the text block one level. Use `\` at line ends to suppress a newline.

```swift
let message = """
    You cannot charge the flux \
    capacitor with a 9V battery.
    """
```

## 4.18.1 String literal content

Within a single string literal, use **either** literal Unicode code points and single-character escape sequences (`\n`, `\t`), **or** 7-bit ASCII with Unicode escape sequences (`\u{XXXX}`). Don't mix the two.

```swift
// ✅ — literals + single-char escapes
let size = "Übergröße\n"

// ✅ — ASCII + Unicode escapes
let size = "Ubergro\u{00DF}e\n"

// ❌ — mixed
let size = "Übergr\u{00F6}\u{00DF}e\n"
```

Isolated combining characters (modifier marks not attached to a base character) must be escaped: `let combining = "\u{0308}"` (combining diaeresis), not the bare character.

## 4.19 Numeric literals

Use `_` separators for readability when meaningful groupings exist. Recommended groupings:
- Decimal: every 3 digits — `1_000_000`.
- Hexadecimal: every 4 digits — `0xFFFF_FFFF`.
- Binary: every 4 or 8 digits — `0b1010_0101`.

Don't group digits in opaque identifiers (e.g., a tracking ID).

## 4.20 Attributes

- **Parameterized attributes** (`@available(...)`, `@objc(...)`) on their own line above the declaration. Lexicographic order if multiple. Same indent as declaration.
- **Non-parameterized attributes** (`@objc`, `@IBOutlet`, `@IBAction`) lexicographic; allowed inline with the declaration if it still fits, otherwise on their own line.

```swift
// ✅
@available(iOS 15.0, *)
public func coolNewFeature() { }

@IBOutlet weak var titleLabel: UILabel!

@discardableResult @objc
private func reloadData() -> Bool { ... }
```

## 4.21 No emoji in source

Don't use emoji as identifiers or in code. No `#imageLiteral` or `#colorLiteral` (Xcode playground literals) in production code — use named asset catalog entries instead.
