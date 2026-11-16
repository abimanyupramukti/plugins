import SwiftUI

@main
struct EvidenceKitApp: App {
    init() {
        let args = CommandLine.arguments
        if let i = args.firstIndex(of: "--render"), i + 1 < args.count {
            let dir = URL(fileURLWithPath: args[i + 1])
            try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            MainActor.assumeIsolated { HeadlessRender.run(into: dir) }
            exit(0)
        }
    }

    var body: some Scene {
        WindowGroup {
            ScrollView {
                VStack(spacing: 24) {
                    ForEach(Gallery.items.indices, id: \.self) { Gallery.items[$0].erasedFrame }
                }
            }
        }
    }
}

@MainActor
enum HeadlessRender {
    static func run(into dir: URL) {
        for item in Gallery.items {
            let name = item.change.name
            write(item.erasedFrame, to: dir.appendingPathComponent("\(name).png"))
            for row in 0..<2 {
                write(AnyView(item.erasedMock(row: row).frame(width: 358).background(Color.white)),
                      to: dir.appendingPathComponent("\(name)-row\(row).png"))
            }
        }
    }

    private static func write(_ view: AnyView, to url: URL) {
        let renderer = ImageRenderer(content: view)
        renderer.scale = 3
        if let data = renderer.uiImage?.pngData() { try? data.write(to: url) }
    }
}
