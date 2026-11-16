---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
I'm joining a new iOS repo and don't know its setup. There is no code to open, so work from what I paste here. Tell me what this project's Swift conventions are: the type prefix, callback style, how view models bind, the Swift version and the iOS deployment target, and where the design system lives.

The repo's AGENTS.md has:

```
## Swift Project Context

### Style
- Type prefix: RX
- Callback style: closure
- Line length: 120

### Codebase
- Design system: Packages/RXDesign/Sources (RXColor, RXFont)

### Conventions
- Never use storyboards.
```

Its CLAUDE.md has:

```
## Swift Project Context

### Style
- Type prefix: NX
- ViewModel binding: @Published
```

Package.swift starts with `// swift-tools-version:5.10` and has `platforms: [.iOS(.v16)]`. The Xcode project says IPHONEOS_DEPLOYMENT_TARGET = 15.0 for the app target.
