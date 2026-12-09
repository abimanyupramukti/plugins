# Linear adapter

How the tracker-agnostic structure maps onto Linear, and the Linear quirks that cost time.

## Mapping
| Concept | Linear |
|---|---|
| Migration | Project (milestones = items, in order) |
| Map | Issue labelled `wayfinder:map` |
| Decision ticket | Child of the map, labelled `wayfinder:audit`, `wayfinder:research` or `wayfinder:grilling` |
| Execution ticket | Issue in the item's milestone, no `wayfinder:*` label, linked with blocks/blocked-by |
| Plan file, Glossary, ADRs, audits, owner lists, Automation log | Project documents (or documents on the ticket that produced them) |
| Living plan | One comment on the item's Step 5 ticket |

## Quirks
- **Bare `#123` becomes a link** to an unrelated GitHub PR once the GitHub integration is on, and escaping doesn't stop it. Write PR numbers as inline code: `` `#123` ``.
- **Duplicate names:** a trashed project can keep the live one's name. Pass the project's uuid, not its name.
- **The MCP can't delete** issues, documents, projects or labels.
  - Deleting needs the GraphQL API with a personal key, revoked afterwards. Collect it with the private secret-input tool when the agent has one (`request_secret` in T3 Code), delivered to a file and read only inside the command; otherwise the user saves it to a file. Never in chat.
  - Prefer editing over deleting and recreating.
- **Bulk rewrites:** show the planned tickets before creating them, then ask `Create these` / `Change the structure` / `Stop` (question tool when the agent has one; otherwise one numbered message, and wait). Rewriting dozens of titles costs an hour of calls.
- **Attachments on an issue don't show on its documents.**
  - Put everything the decision needs into the document body.
  - Attach the full report to the ticket as a file, with local paths scrubbed.
- **Markdown renumbers lists:** use plain `1.` numbering and let it render.
- **Editing the living plan comment** with `save_comment` resends the whole body.
  - Fetch the comment once by id and keep its id for the session.
  - Batch the edits into one save.
  - Never `list_comments` repeatedly to find it again.
- **List calls with descriptions** can return tens of KB. List without descriptions first, then fetch only the issues you need.
