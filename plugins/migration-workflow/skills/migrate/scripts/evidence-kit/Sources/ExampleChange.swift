import SwiftUI

struct ExampleChange: ChangeMock {
    let change = Change(name: "chipBorder", before: 0xDCDDE3, after: 0xDDDEE6, afterName: "mid-neutral-100", distance: "ΔE00 1.0")
    let context = "Search > Filters > Selected chip"

    func mock(row: Int) -> some View {
        HStack(spacing: 8) {
            ForEach(["Condo", "2 beds", "< 1.5M"], id: \.self) { label in
                Text(label)
                    .font(.system(size: 13, weight: .medium))
                    .foregroundStyle(Color(hex: 0x1A2258))
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                    .background(Capsule().fill(Color.white))
                    .overlay(Capsule().stroke(change.color(row: row), lineWidth: 1))
            }
        }
    }
}

#Preview { ExampleChange().frame }
