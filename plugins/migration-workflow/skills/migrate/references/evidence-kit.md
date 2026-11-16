# Tier B evidence kit

Tier B needs one before/after per changed value. The owner sees exactly what changes and nothing else.

## Rules
- **Mock the most descriptive real component** that uses the value: a card, a chip, a row. Not a swatch, and not a generic specimen. Build it in a scratch SwiftUI project outside the repo, and never add snapshot or change-sheet code to the shipped module.
- **Only the changed value differs** between Before and After. Every other value is hard-coded from the source.
  - Check the output with `scripts/evidence-kit/pixdiff.py` or by eye on a downscaled copy.
  - A mock that accidentally picks up a dynamic or system value will differ in rows that shouldn't change.
- **Caption** each pair with the value name, both values, and the distance (ΔE00 for colours, from `scripts/de00.py`).
- **Never-visible or server-driven sites** (the server overrides the value, every caller overrides it, it's canvas-only in IB) don't get a mock. List them in the PR with the evidence.
- **Match the real UI.** Before rendering, check the component's real structure: banded columns, header widths, states. A mock that misrepresents the component gets rejected by the owner.

## Kit
`scripts/` paths in this file are in the migrate skill's directory (`<migrate skill directory>/scripts/`), not the project's.

`scripts/evidence-kit/` (copy it to scratch, outside the repo):
- `Sources/BeforeAfter.swift` — `Change` (name, before, after, new name, distance), the `ChangeMock` protocol and the stacked Before/After frame.
- `Sources/ExampleChange.swift` — one mock + `#Preview`; copy it per changed value and register it in `Sources/Gallery.swift`.
- `render.py` — renders `#Preview`s through Xcode's bridge (`xcrun mcpbridge`, `RenderPreview`) into `snapshots/`.
- `pixdiff.py` — differing pixels and their bounding box between the two rows (needs Pillow).

```bash
xcodegen generate
python3 render.py Sources/ChipBorderChange.swift
```

When Xcode blocks on its approval prompt or the bridge is flaky, use the headless fallback — `ImageRenderer`, no Xcode involved; the simulator writes straight to a host path:

```bash
xcodebuild -project EvidenceKit.xcodeproj -scheme EvidenceKit -destination "id=$SIM_ID" -derivedDataPath /tmp/ek-dd build -quiet
xcrun simctl install "$SIM_ID" /tmp/ek-dd/Build/Products/Debug-iphonesimulator/EvidenceKit.app
xcrun simctl launch --console-pty "$SIM_ID" local.evidencekit --render /tmp/evidence
python3 pixdiff.py /tmp/evidence/<name>-row0.png /tmp/evidence/<name>-row1.png
```

Boot `$SIM_ID` first the way the host or the user's instructions say (a device panel, a simulator tool they name); plain `xcrun simctl boot "$SIM_ID"` is only the fallback when nothing is set, because a host may need to own the boot to show or slim the device.

It writes `<name>.png` (the captioned pair) and `<name>-row0/1.png` (each row alone, for `pixdiff.py`).

## Attaching to the PR
Once the PR exists:
1. Upload with `gh pr edit <n> --attach <png>`. Check `gh pr edit --help | grep attach` first; older `gh` versions lack it.
2. Put the images in the PR's change table as `<img src="…" width="280" alt="<value> before and after">`.

Keep them in the body, not a comment.

| Change | Where | Snapshot |
|---|---|---|
| `<name>`: `#OLD` → `<new> #NEW` (ΔE00 1.3) | Feature > Screen > Component | `<img …>` |
