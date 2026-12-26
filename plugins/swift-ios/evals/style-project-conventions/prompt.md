---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
I'm joining a new iOS repo and don't know its setup. There is no code to open, so work from what I paste. Tell me this project's Swift conventions: the type prefix, line length, callback style, how view models bind, the Swift version and the iOS deployment target, and where the design system lives.

The repo's AGENTS.md has:

```
# Working in this repo

- Prefix our types with RX.
- Views report events through closures, not delegates.
- Colors and fonts come from RXColor and RXFont in Packages/RXDesign/Sources.
- Never use storyboards.
```

Its CLAUDE.md has:

```
- Prefix our types with NX.
```

The repo root also has a `.swiftlint.yml` with:

```
line_length:
  warning: 120
  error: 120
```

The app's view models all look like this one, in App/Search/RXSearchViewModel.swift:

```swift
@MainActor
final class RXSearchViewModel: ObservableObject {
    @Published private(set) var results: [RXListing] = []
}
```

The Xcode project compiles the app target with SWIFT_VERSION = 5.0 and IPHONEOS_DEPLOYMENT_TARGET = 15.0. There is also a Package.swift, used only for build tools, which starts with `// swift-tools-version:5.10` and has `platforms: [.iOS(.v16)]`.
