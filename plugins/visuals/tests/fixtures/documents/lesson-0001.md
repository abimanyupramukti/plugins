---
kind: lesson
id: app-intents-0001
title: Intents and App Shortcuts
course: App Intents
number: 1
minutes: 12
win: read and write the smallest useful intent for 99, "Open Shortlists", and explain how Siri knows about it the moment the app is installed, before anyone opens 99.
ideas:
  - An intent is a struct the compiler describes for the system
  - An App Shortcut gives the intent a phrase, on install
example: examples/0001-open-shortlists.swift
links:
  - "[Course map](index.md)"
  - "[Anatomy of an intent](reference-anatomy.md)"
---

## An intent is a struct the compiler describes

### What it is | `AppIntent`

An *app intent* is one action your app offers to the rest of the system: Siri, Spotlight, the Shortcuts app, the Action button, widgets. You write it as a type that adopts the `AppIntent` protocol.[AppIntent](https://developer.apple.com/documentation/appintents/appintent){cite} It needs two things:

```terms
| Member | Job |
| `static let title` | A short name people see, written as a verb then a noun in title case: "Open Shortlists".[title](https://developer.apple.com/documentation/appintents/appintent/title){cite} |
| `func perform()` | Does the action and returns a result. `.result()` just means "done".[perform()](https://developer.apple.com/documentation/appintents/appintent/perform()){cite} |
```

The important part is **when** the system learns about this. 99 never registers it at runtime. While building, the compiler writes a description of every intent into the app bundle, and Siri and Shortcuts read that description.[App Intents](https://developer.apple.com/documentation/appintents){cite} ==So the struct itself is the whole contract.== ![Shortcuts app listing the intent](capture-tip.png)

### In 99 | Shortlists deep link {beside}

```swift title="OpenShortlistsIntent.swift" mark=2
struct OpenShortlistsIntent: AppIntent {
    static let title: LocalizedStringResource = "Open Shortlists"
    static let openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        if let url = DashboardURLType.shortlists.url {
            LSAppCall.sharedInstance().open(url)
        }
        return .result()
    }
}
```

It goes through the deep link the app already has: `LSURLInterceptor.DashboardURLType.shortlists` → `<scheme>://shortlists`.

```callout note
`openAppWhenRun = true` brings 99 to the foreground, which the shortlists screen needs. iOS 26 replaced it with `supportedModes`, but 99 still supports iOS 16, so this is the line that works on every version.[openAppWhenRun](https://developer.apple.com/documentation/appintents/appintent/openappwhenrun){cite} Lesson 0002 covers it properly.
```

### Where the description comes from | Build time

```mermaid
flowchart LR
  Source[Intent struct] --> Compiler[Compiler]
  Compiler --> Bundle[Description in the app bundle]
  Bundle --> Siri[Siri and Shortcuts read it]
```

## An App Shortcut gives it a phrase

### What it adds | `AppShortcutsProvider`

An intent on its own shows up in the Shortcuts app, but someone has to find it and build a shortcut. An *App Shortcut* packages the intent with spoken phrases, a short title and an icon. It works as soon as the app is installed, and you don't register anything.[App Shortcuts](https://developer.apple.com/documentation/appintents/app-shortcuts){cite}

`\(.applicationName)` is a *token*. The system fills in the app's name. Every phrase must include the app name. Keep phrases short enough to remember.[HIG](https://developer.apple.com/design/human-interface-guidelines/app-shortcuts){cite}

### In 99 | One provider type {beside}

```swift title="ListingsShortcuts.swift"
struct ListingsShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: OpenShortlistsIntent(),
            phrases: [
                "Open my shortlists in \(.applicationName)",
                "Show \(.applicationName) shortlists",
            ],
            shortTitle: "Shortlists",
            systemImageName: "heart"
        )
    }
}
```

### Intent only vs. with an App Shortcut

```compare
| | Intent only | Intent + App Shortcut |
| In the Shortcuts app | Yes, as an action to add | yes: Yes, ready to run |
| "Hey Siri, open my shortlists in 99" | no: No | yes: Yes, right after install |
| Who sets it up | The user | yes: You, in code |
```

## Try it | 5 minutes

### Break the intent on purpose | `examples/0001-open-shortlists.swift`

````steps
- predict: **Predict first:** if you delete the `static let title` line, does it fail *when you compile* or only *when Siri runs it*? Write down your answer.
- Typecheck the working file. The example file has small stand-ins for `LSAppCall` and `DashboardURLType` so it builds on its own. No output means it compiles.

  ```sh
  cd ~/Documents/Obsidian/Learning/App\ Intents/examples
  xcrun -sdk iphonesimulator swiftc -typecheck -target arm64-apple-ios16.0-simulator 0001-open-shortlists.swift
  ```
- Make a copy without the title and typecheck that:

  ```sh
  sed '/static let title/d' 0001-open-shortlists.swift > /tmp/no-title.swift
  xcrun -sdk iphonesimulator swiftc -typecheck -target arm64-apple-ios16.0-simulator /tmp/no-title.swift
  ```

  You should see `error: type 'OpenShortlistsIntent' does not conform to protocol 'AppIntent'` and `note: protocol requires property 'title' with type 'LocalizedStringResource'`.
- Check your prediction. Then write one phrase of your own for "Open Saved Searches" (`DashboardURLType.savedSearch`) and say it aloud. If it's awkward to say, shorten it.
````

```predict
question: You delete the title and compile. What does the compiler say about `OpenShortlistsIntent`?
answer: It does not conform to `AppIntent`, because `title` is a protocol requirement.
```

## Check yourself | One try per question

```quiz
question: How does Siri know that `OpenShortlistsIntent` exists **before 99 has ever been opened**?
a: The app registers it on launch
b: Siri downloads it from App Store
c: The compiler writes it into metadata
d: The user adds it in Shortcuts
answer: c
feedback: The compiler generates a description of every intent while building, and it ships inside the app bundle. Nothing runs at launch.
---
question: Besides `title`, which is the **only method** a plain `AppIntent` must implement?
a: `perform()`
b: `resolve()`
c: `handle()`
d: `confirm()`
answer: a
feedback: `perform()` does the action and returns a result. `handle` and `resolve` come from the older SiriKit intent handlers. App Intents fills in parameters before calling `perform()`.
---
question: You delete `static let title`. **When** do you find out?
a: When Siri tries to run it
b: At compile time, a conformance error
c: When App Review checks the build
d: Never, title has a default value
answer: b
feedback: `title` is a protocol requirement, so the type stops conforming to `AppIntent` and the compiler stops. You saw this in the Try-it.
---
question: A teammate writes the phrase **"Open my shortlists"**. What does Apple's guidance say is missing?
a: A parameter for the listing type
b: A system image for Siri results
c: A shorter title for Spotlight results
d: The app's name, as a token
answer: d
feedback: Every App Shortcut phrase has to include the app name, written as `\(.applicationName)`, so Siri knows which app to send it to.
---
question: What does an **App Shortcut** add that the bare intent does not have?
a: The code that performs the action
b: A deep link the app handles
c: Phrases that work right after install
d: Permission to run in the background
answer: c
feedback: The intent already has the code. The App Shortcut adds phrases, a short title and an icon, so Siri and Spotlight can offer it as soon as the app is installed, without any setup by the user.
---
question: `OpenShortlistsIntent` sets **`openAppWhenRun = true`**. Why does it need that?
a: Shortlists is a screen inside 99
b: Intents cannot run without network access
c: Siri requires it for every intent
d: It makes the shortcut appear faster
answer: a
feedback: The action is "show this screen", so 99 has to come to the foreground. An intent that only fetches or changes data can run without opening the app. That's lesson 0002.
```

## Next

```next
Read next: [Creating your first app intent (Apple)](https://developer.apple.com/documentation/appintents/creating-your-first-app-intent). Read the sections on the structure and on `perform()`, and skip parameters for now.
Keep: [Anatomy of an intent](reference-anatomy.md): the members, the shortcut, the rules.
Then: Lesson 0002 (coming after your score) · [Course map](index.md)
Stuck?: Ask your teacher (Claude). For example: "Android AppFunctions also generates its schema at build time. So what does App Shortcuts give iOS that Android doesn't have?"
```
