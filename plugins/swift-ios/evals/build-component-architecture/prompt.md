---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
I'm about to add an RXCheckoutSummaryView to a UIKit screen and want to settle how it talks to its screen and how its view model feeds it, before any code. It has eight events the host must handle (edit address, edit payment, apply promo, remove promo, change tip, place order, cancel, show terms). It currently keeps the whole `RXOrder` model in a property and decides which buttons to show from `order.status`.

Our conventions, from the repo's AGENTS.md and project file:
- Callback style: closure
- ViewModel binding: closure
- Layout system: SnapKit
- Deployment target: iOS 16
Don't write the component, I just want your architectural call.
