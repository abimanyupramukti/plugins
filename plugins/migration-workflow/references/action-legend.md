# Action legend

Every legacy row in the migration map gets exactly one action. The profile defines "same", "near" and "far" for its kind (ΔE00 for colours, the scale step for spacing, the request/response diff for networking, and so on).

| Action | Tier | Meaning |
|---|---|---|
| Map | A | Same value as a source entry; only the reference changes |
| Rename | A | Same value; only the name differs |
| Snap | B | Near a source entry; moves to it, an intended visible change |
| Drift | B | Same name already, but the legacy value differs from the source; the source wins |
| Owner list | — | Far from any source entry; no change until the owner answers map / add / drop |
| Deferred | — | Belongs to a later item or decision; record which one |
| Delete | — | Unused; removed in step 6 |
| Out of scope | — | Stays where it is; record why |

## Rules
- **A row's tier comes from what the user sees**, not from how big the diff is. A row that only loses a variant the app never shows (for example, a dark appearance while the app is locked to light) is Tier A. Note it in the PR.
- **A composite moves whole or not at all.** Examples: a gradient, a component's state set, a request and its response model. If some parts have no near match, defer the whole thing to the owner list rather than shipping half of it.
- **Map candidates come only from the core set.** The plan file's never-map targets (brand, transit, a feature's private values) are never offered as replacements.
- **Fixture rows** carry old name, old value, new name and tier. A test asserts that Tier A rows keep their value and that every new name exists.
