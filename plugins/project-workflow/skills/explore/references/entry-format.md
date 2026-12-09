# Entry format

The knowledge base is reference: neutral claims, each with its evidence. Steps that
do something belong in a runbook or how-to note; an entry links to it.

## Contents

- Files
- Topic note
- Entry fields
- Callouts
- Outside Obsidian

## Files

```
Knowledge/            in the project's doc home, or .context/knowledge/
  Index.md            one line per topic note; agents read this first
  <Topic>.md          one note per subject: "Update paths", "ADB access"
```

`Index.md`:

```markdown
# Knowledge index

- [[Update paths]] — which update routes keep or wipe /data (UP)
- [[ADB access]] — codes and steps that give a root shell (ADB)
```

Each topic note has a short ID prefix, shown in the index. When a note passes
about 30 entries, split it by subject and update the index.

## Topic note

```markdown
---
subject: firmware updates
environment: <device model>, vendor firmware 4.2
updated: 2026-11-14
---
# Update paths

## UP-3 A USB stick with update.zip at the root installs on insert and wipes /data
- level: tested ^up-3
- environment: build 4.2.0826

> [!danger]- Verify: wipes /data
> 1. Copy a firmware zip to the root of a USB stick as `update.zip`.
> 2. Insert the stick into the unit.
> 3. Wait for the reboot, then run `adb shell getprop ro.build.version.incremental`.
> 4. Check that the build changed and user data is gone.

> [!evidence]- Evidence
> | Date | Method | Result | Source |
> |---|---|---|---|
> | 2026-11-14 09:29 | device | build after insert = 4.2.0624, user data gone | [[Log#2026-11-14]] |
```

## Entry fields

- **Heading**: `## <ID> <the claim as a sentence>`. The heading states the claim,
  not a topic name, scoped to what the evidence shows. What it doesn't show yet
  becomes an open question in the notebook, or stays out. The ID is the note's
  prefix plus the next free number.
- **level**: one level from evidence.md, then the entry's block ID: the ID in
  lowercase after `^` (`- level: seen ^up-1`). Links to an entry use the block
  ID, `[[Update paths#^up-1|UP-1]]`, so they keep working when the heading is
  reworded.
- **environment**: the conditions the claim was checked under (build, board, app
  version). An entry inherits the note's frontmatter `environment` and adds what is
  specific to it.
- **if wrong**: for a `guess` only, what breaks or changes if it turns out false.
- **superseded by**: for a `superseded` entry, the new IDs.

## Callouts

All callouts are folded (`-`). The title stays visible when folded.

| Callout | Holds |
|---|---|
| `> [!evidence]- Evidence` | The evidence table: `Date \| Method \| Result \| Source`, one row per check. |
| `> [!verify]- Verify` | Numbered steps that check the claim again. A side effect is fine when the steps themselves restore it. |
| `> [!danger]- Verify: <what it destroys>` | Steps for a check that can lose data or settings its own steps don't restore, including a check that does damage only if the claim is wrong. |
| `> [!undo]- Undo` | Numbered steps that reverse a change the entry describes. |

An entry with no verify callout has no check, for example a claim read from a
datasheet. Every entry has an evidence callout.

### Danger: three confirmations

Before running any `[!danger]` check, ask the user three separate times through
the question tool when the agent has one (AskUserQuestion in Claude Code);
otherwise in three separate messages, waiting for each answer. Any answer other
than yes stops it. A subagent never runs a `[!danger]` check: it reports the
check back instead.

1. **Run it?** State what will be destroyed.
2. **Backup checked?** Name the backup, its date, and whether its restore is tested.
3. **Last chance.** Asked right before step 1, repeating what will be lost.

An approval from an earlier session or for another step is never one of the three.

### Undo

A change counts as reversible only after its undo steps have been done once and
have an evidence row. Until then, treat it as irreversible.

## Outside Obsidian

Where callouts don't render (a `.context/` folder viewed on GitHub), use
`<details>` with the same title and content:

```markdown
<details><summary>Evidence</summary>

| Date | Method | Result | Source |
|---|---|---|---|
| 2026-11-14 09:29 | device | build after insert = 4.2.0624 | Log.md, 2026-11-14 |

</details>
```

Keep a blank line after `<summary>` and before `</details>` so the table renders.
