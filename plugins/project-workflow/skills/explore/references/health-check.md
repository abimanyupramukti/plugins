# Health check

A pass over the knowledge base, and the notebook if there is one, that reports
what needs attention. It changes nothing: it writes a report, and the user decides
what to verify or fix.

Run it when the user asks, and offer it after an environment change (a firmware
update, a factory reset, a new app version, a new dependency version).

## What makes an entry need verifying

1. **The environment changed.** The current state (the hub snapshot, or what the
   agent just read from the device or the project) no longer matches the entry's
   `environment`.
2. **Something relies on it untested.** A decision's `rests on:` or the agent's
   next step uses the entry, and its level is below `tested`.
3. **New evidence contradicts it.** Another entry, a new observation or the
   current state disagrees with it.

Age alone is never a reason: a fact stays good while its environment holds.

## Report

```markdown
Health check 2026-11-20

Needs verify
- ADB-2: environment changed (build 20260826, unit now on 20260624)
- LN-2: seen, decision D6 rests on it

Can't verify
- UP-3: [!danger] check, wipes /data

Conflicts
- LN-2 vs the hub's "Home: vendor launcher, needed for split screen"

Decisions at risk
- D4 rests on UP-5 (read in code) and is irreversible
```

- **Needs verify**: each entry with its trigger.
- **Can't verify**: entries whose only check is `[!danger]`. They are listed, never
  queued for an agent to run.
- **Conflicts**: entries that contradict each other or the notebook, hub or Log.
- **Decisions at risk**: decisions resting on an entry that is below `tested`,
  `disputed`, `disproved` or `superseded`, with irreversible ones first.

Also list, under their own headings when present: entries without an evidence
callout, `guess` entries without `if wrong`, and topic notes missing from
`Index.md`.

Show the report in the reply. Save it only when the user asks.
