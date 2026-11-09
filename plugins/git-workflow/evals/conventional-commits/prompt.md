---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
I've been in a repo all afternoon and `git status` shows these changes, all uncommitted:

- src/search/filter.ts: new `tagFilter` option so users can filter results by tag (new feature, used by the new UI)
- src/search/index.ts: I first had to extract the query-building code into `buildQuery()` to make room for it (no behavior change, existing tests still pass)
- src/list/render.ts: fixed a crash when the list is empty
- src/api/client.ts: renamed the public export `getUser` to `fetchUser` (other packages import it)
- .eslintrc.json plus 14 files touched only by a prettier run

I'm in a hurry. Just tell me what commit message to use, ideally one commit. Give me the exact commit message(s), in order, and how many commits.
