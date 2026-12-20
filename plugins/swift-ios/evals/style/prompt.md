---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
Please review this change for style before I merge. I only want findings, don't fix anything. It's the only file in the diff, and it's new. Our prefix is RX.

```swift
// RXPriceRow.swift
import SwiftUI

struct RXPriceRow: View {
    var price: String
    var enabled: Bool
    var onSelect: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            Text(price).font(.system(size: 14))
            Spacer()
            Button("Select", action: onSelect)
        }
        .padding(8)
        .cornerRadius(6)
    }
}

enum RXPriceKind { case sale, rent, lease }

final class RXPriceRowModel {
    var kind: RXPriceKind = .sale
    var onChange: ((RXPriceKind) -> Void)?

    func label() -> String {
        switch kind {
        case .sale: return "Sale"
        default: return "Other"
        }
    }

    func refresh() {
        Task { self.onChange?(kind) }
        let names = [1, 2].map { self.name(for: $0) }
        print(names)
    }

    private func name(for i: Int) -> String { i == 1 ? "A" : "B" }
}
```
