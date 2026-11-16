import SwiftUI

extension Color {
    init(hex: UInt32) {
        self.init(
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255)
    }
}

struct Change {
    let name: String
    let before: UInt32
    let after: UInt32
    let afterName: String
    let distance: String

    func color(row: Int) -> Color { Color(hex: row == 0 ? before : after) }
}

protocol ChangeMock {
    associatedtype Mock: View
    var change: Change { get }
    var context: String { get }
    @ViewBuilder func mock(row: Int) -> Mock
}

extension ChangeMock {
    var frame: some View { BeforeAfter(change: change, context: context) { mock(row: $0) } }
    var erasedFrame: AnyView { AnyView(frame) }
    func erasedMock(row: Int) -> AnyView { AnyView(mock(row: row)) }
}

struct Swatch: View {
    let title: String
    let hex: UInt32

    var body: some View {
        HStack(spacing: 6) {
            RoundedRectangle(cornerRadius: 3).fill(Color(hex: hex)).frame(width: 14, height: 14)
                .overlay(RoundedRectangle(cornerRadius: 3).stroke(Color(hex: 0xEAEBF0)))
            Text("\(title) #\(String(format: "%06X", hex))").font(.system(size: 11, weight: .semibold))
        }
        .frame(height: 16)
    }
}

struct BeforeAfter<Content: View>: View {
    let change: Change
    let context: String
    @ViewBuilder let content: (Int) -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(change.name).font(.system(size: 17, weight: .bold))
                Text(context).font(.system(size: 12)).foregroundStyle(.secondary)
            }
            ForEach(0..<2, id: \.self) { row in
                VStack(alignment: .leading, spacing: 8) {
                    Swatch(
                        title: row == 0 ? "Before" : "After (\(change.afterName))",
                        hex: row == 0 ? change.before : change.after)
                    content(row)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(10)
                        .background(Color(hex: 0xF8F8FA))
                        .clipShape(RoundedRectangle(cornerRadius: 8))
                }
            }
            Text("Distance \(change.distance)").font(.system(size: 11)).foregroundStyle(.secondary)
        }
        .padding(16)
        .frame(width: 390, alignment: .leading)
        .background(Color.white)
        .environment(\.colorScheme, .light)
    }
}
