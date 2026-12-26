# Reading a project's Swift conventions

Where the `swift-ios` skills find each value they need from a project. The project already states them in its rules, tool configs, project files and code, so read them there.

## Contents

- Which source wins
- Where to look
- Reporting the conventions

## Which source wins

1. **Written rules**: every `AGENTS.md` and `CLAUDE.md` from the file you're working on up to the repo root, read whole, plus the files they import. They win over everything below, including this plugin's style guide. When one fits a component poorly, `skills/build-component/references/architecture.md` says how to raise that with the user. The file nearest the code wins over one further up; in the same folder, `AGENTS.md` wins over `CLAUDE.md`.
2. **Tool and project files**: lint and format configs, `Package.swift`, the Xcode project.
3. **The surrounding code**: what the neighbouring files consistently do.
4. **The default** in the table below.

Look up only the values the task needs. When two sources disagree on one of them, apply the winner and say so in your response, so the user can fix the stale one.

## Where to look

Written rules come first for every row; the second column says where to look when they are silent.

| Value | Look in | When nothing is found |
|---|---|---|
| Type prefix | First-party types near the code (`ABCardView`, `ABUser` → `AB`) | No prefix |
| Lint and format config | The nearest `.swiftlint.yml` and `.swift-format` from the file's folder up to the repo root, then a config path passed in CI, build phases or scripts. SwiftLint merges a nested config with the ones above it, so read them all and pass each with its own `--config`, root first | The project has no config |
| Line length, indentation | The formatter's config, then the linter's, then the neighbouring files. A config that doesn't set the value means that tool's own default: 100 columns and 2 spaces for swift-format, 120 columns for SwiftLint, which checks indentation only when `indentation_width` is enabled. A disabled rule sets nothing | 100 columns, 4 spaces |
| Swift version | For the target that compiles the file: `SWIFT_VERSION` in `project.yml` or the `.pbxproj`, or `swift-tools-version` in its `Package.swift`; then `.swift-version`. `SWIFT_VERSION` is the language mode, so it decides strict concurrency; newer syntax depends on the Xcode version | 5.10 |
| Deployment target | For the target that compiles the file: `deploymentTarget` or `IPHONEOS_DEPLOYMENT_TARGET` in `project.yml`, `IPHONEOS_DEPLOYMENT_TARGET` in the `.pbxproj` or its `.xcconfig` files, or `platforms:` in its `Package.swift`. When several targets compile it, the lowest | iOS 17 |
| Layout system (UIKit) | Layout imports and calls in neighbouring views | `NSLayoutConstraint` |
| Callback style | How neighbouring components report events | The pattern that fits the component |
| View model binding | Neighbouring view models | The default for the framework and deployment target |
| Subview lifecycle (UIKit) | How neighbouring views declare subviews | `lazy` |
| Design system, base classes, helpers, localization | A search of the whole codebase and its packages | Say that none was found |

- When `project.yml` exists, it wins over the `.pbxproj` it generates, which may be stale.
- Skip vendored and generated folders (`Pods/`, `Carthage/`, `.build/`, `DerivedData/`): their settings and style aren't the project's.
- An app's `Package.swift` may exist only for tooling or tests, so its values don't apply to files the Xcode project compiles.

## Reporting the conventions

When the user asks what the conventions are, list each value with the file it came from, mark defaults as defaults, and name any disagreement between sources. Report only what the sources say, and write no code.
