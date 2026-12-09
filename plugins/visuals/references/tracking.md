# Tracking on a board

Each project tracks plans in one place. `.context/tracking.json` names the tracker, plus whatever
it needs to find the right team or project:

```json
{ "tracker": "Linear", "team": "ENG", "project": "Plugins" }
```

```json
{ "tracker": "GitHub", "repo": "owner/name", "project": 4 }
```

`tracker` is any name; the page and the sync reminder show it as written. No file, or
`"tracker": "local"`, means the `.progress.json` next to the plan is the only record.

Use the connected MCP tools for that tracker; never call its API by hand. If no tools for it are
connected, say so once and keep tracking locally.

## Shape

- One issue per plan, titled with the plan title. Its description is the `Outcome` line, the
  changes for the user and the open questions with their defaults.
- One sub-issue per step, titled `S<n> <step title>`. Its description is `done-when`, `files` and
  `check`. Never renumber or reuse step IDs. A tracker without sub-issues gets one issue per step
  linked to the plan's issue, or a checklist in the plan's issue when it has no links either.
- Store the IDs and links in the progress file so the page links to them:

```json
{
  "board": { "tracker": "Linear", "id": "ENG-120", "url": "https://linear.app/…/ENG-120" },
  "steps": { "S1": { "status": "done", "url": "https://linear.app/…/ENG-121" } }
}
```

Create the issues when the plan is approved (accepted in plan mode, or the user said yes to it)
and you start tracking it; if neither happened, ask before creating them. Before creating, search
for an issue with the same title so a second session doesn't make duplicates.

## Status

Move each issue to the state in the team's workflow closest to its progress; never create states.

| Progress | State on the board | In Linear | In Jira |
|---|---|---|---|
| `todo` | Not started | Todo | To Do |
| `fail` | Being worked on, with a comment holding the failing output | In Progress | In Progress |
| `ask` | Waiting for the user's review | In Review | In Review, or In Progress with a comment if there is none |
| `blocked` | Not started, with a comment naming what blocks it | Todo | Blocked if it exists, else To Do |
| `done` | Finished, with a comment holding the proof | Done | Done |

## Who decides

- The checks decide `auto` steps. A board moved to Done by hand does not make an `auto` step done:
  run its check, and if it fails, move the issue back with the output.
- The user decides `manual` steps. When the user moves a `manual` step's issue to Done, or says it
  is fine, that is their OK: set the step to `done` with "approved by the user on the board" as
  proof.
- Read the board before updating progress, so you never overwrite the user's change.
- After every progress change, update the board in the same turn.
