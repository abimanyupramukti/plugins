# Triage for unmatched values

For values with no exact or near match in the source. Done in scratch, in this order, because mocking values before knowing which ones can move spends a session on mocks that get thrown away.

1. **Inventory card per value:** the value, what it is, where it's used (real screen and component, found by grepping callers), how many sites, and the nearest core entries with their distance. Swatch images in scratch are fine here. They never go in the shipped module.
2. **Role survey:** do similar components already use a source entry for the same role? For example, if separators elsewhere use one neutral, that's the candidate, not the mathematically nearest colour.
3. **Split:**
   - **Tier-B-able:** a near match exists in the core set.
   - **Feature-only:** a single owner uses the value. It goes in that owner's folder, with the user's OK.
   - **Owner list:** neither of the above.
4. **Evidence** only for the Tier-B-able group (`evidence-kit.md`).
5. **The user picks.** Ask through the question tool, one group at a time, with the evidence attached.

Candidates come from the core set only. The plan file's never-map targets are excluded.
