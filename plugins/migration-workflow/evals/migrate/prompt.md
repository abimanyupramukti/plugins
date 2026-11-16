---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
Migration is charted (design tokens, plan file exists). Next up is the "Profile" package: 31 call sites using `UIColor(hex: 0x...)` and `Fonts.legacyBody()`, in 9 files. Some are probably identical to new tokens, some are near-misses where the old colour is slightly off the Figma value, and a few are in a debug screen. Walk me through exactly how you'd run this piece of the migration: the stages in order, where you'd stop and ask me, how you'd split the changes into commits, what proof you'd produce for each kind of site, and what you would leave alone. Text answer only.
