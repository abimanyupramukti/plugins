# Writes to App Store Connect

How a write is reviewed and sent. Every skill that writes follows this.

## Review before a write

The user reviews what will change, not the helper's raw request. Don't run `asc` without
`--apply` to show its output; build the review from the request you are about to send.

Show one table, a row per write, in the order you will send them:

| Step | Action | Target | Values sent |
|---|---|---|---|
| `1/2` | Create TestFlight tester | Group "QA" in "Reader App" (`a1b2…`) | email `reader@example.com`, first name, last name |
| `2/2` | Add tester to group | Group "QA" in "Reader Dev" (`c3d4…`) | tester `e5f6…` |

- **Target:** name the app and the resource by its display name with the id next to it.
  Names repeat across apps and teams; the id is what the API uses.
- **Values sent:** every value, in full: emails, roles, versions, booleans, ids. Flag a
  list that replaces the whole current list.
- Under the table, one line per consequence the user can't undo or that reaches other
  people (an invitation email, a build sent to Apple, testers losing access).

Ask for the yes with the question tool when the agent has one (AskUserQuestion in Claude
Code: `Send it` / `Change something`); otherwise in one short message, and wait.
Send each write with `--apply` only after the user's yes to that table. A yes covers
the table it was given for, nothing else.

In Claude Code, the apply hook then shows each request's facts and values once more and
asks to confirm; that prompt checks the request against the table. Codex doesn't run the
hook, so the yes to the table is the only confirmation there.

## When Apple rejects a write

Read the error (`requests.md` §Errors). If the fix changes the plan (splitting one request
into several, another endpoint, other values), show the new table with renumbered steps
and ask again. Retrying the same request unchanged after a transient error (429, 5xx) needs
no new yes.
