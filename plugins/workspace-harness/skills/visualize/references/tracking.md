# Tracking on a board

Each project tracks plans in one place. `.context/tracking.json` sets it:

```json
{ "tracker": "linear", "team": "ENG", "project": "Plugins" }
```

```json
{ "tracker": "jira", "project": "PLUG" }
```

No file, or `"tracker": "local"`, means the `.progress.json` next to the plan is the only record.
Use the connected Linear or Atlassian MCP tools; never call their APIs by hand. If the tools are
not connected, say so once and keep tracking locally.

## Shape

- One issue per plan, titled with the plan title. Its description is the `Outcome` line, the
  changes for the user and the open questions with their defaults.
- One sub-issue per step, titled `S<n> <step title>`. Its description is `done-when`, `files` and
  `check`. Never renumber or reuse step IDs.
- Store the IDs and links in the progress file so the page links to them:

```json
{
  "board": { "tracker": "linear", "id": "ENG-120", "url": "https://linear.app/…/ENG-120" },
  "steps": { "S1": { "status": "done", "url": "https://linear.app/…/ENG-121" } }
}
```

Create the issues when the plan is approved and you start tracking it. Before creating, search
for an issue with the same title so a second session doesn't make duplicates.

## Status

| Progress | Linear | Jira |
|---|---|---|
| `todo` | Todo | To Do |
| `fail` | In Progress, with a comment holding the failing output | In Progress, same comment |
| `ask` | In Review | In Review, or In Progress with a comment if there is none |
| `blocked` | Todo, with a comment naming what blocks it | Blocked if it exists, else the same comment |
| `done` | Done, with a comment holding the proof | Done, same comment |

Use the closest state the team's workflow has; never create states.

## Who decides

- The checks decide `auto` steps. A board moved to Done by hand does not make an `auto` step done:
  run its check, and if it fails, move the issue back with the output.
- The user decides `manual` steps. When the user moves a `manual` step's issue to Done, or says it
  is fine, that is their OK: set the step to `done` with "approved by the user on the board" as
  proof.
- Read the board before updating progress, so you never overwrite the user's change.
- After every progress change, update the board in the same turn.
