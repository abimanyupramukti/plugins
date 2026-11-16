---
kind: reference
id: app-intents-anatomy
title: Anatomy of an intent
course: App Intents
links:
  - "[Lesson 0001](lesson-0001.md)"
---

The members, the shortcut and the rules, on one printable page.

## The members

```terms
| Member | Job |
| `static let title` | The name people see, verb then noun. |
| `func perform()` | Does the action and returns `.result()`. |
| `openAppWhenRun` | Brings the app to the foreground first. |
```

```swift title="Smallest intent" mark=2
struct OpenShortlistsIntent: AppIntent {
    static let title: LocalizedStringResource = "Open Shortlists"
    func perform() async throws -> some IntentResult { .result() }
}
```

## The rules

```compare
| | Intent only | Intent + App Shortcut |
| Siri phrase | no: None | yes: Works after install |
| Set up by | The user | yes: You, in code |
```

```callout warn
Every phrase has to include `\(.applicationName)`.
```

```sources
```
