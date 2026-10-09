---
name: xcode-cloud
description: >-
  Use when reading, creating, or changing Xcode Cloud workflows or builds through
  the App Store Connect API, or answering how Xcode Cloud CI is configured —
  ciProducts, ciWorkflows (start conditions, actions, test plans and destinations,
  Xcode and macOS versions), build runs and why one failed, repositories and
  branches — and whenever environment variables, secrets, shared environment
  variables, or ci_scripts (ci_post_clone.sh, CI_* variables) come up, including
  syncing or templating workflows across many apps. Load app-store-connect:asc-api
  too for authentication and request mechanics.
---

# Xcode Cloud via the App Store Connect API

**Read before you write.** Workflow updates replace whole arrays and objects, and
some workflow settings are not in the API at all. Code that builds a workflow
from scratch and PATCHes it silently erases settings it did not know about.

Fact tags (`[docs 2026-10-09]`, `[inferred]`, `[live]`) mean what
`app-store-connect:asc-api` says they mean. If its MCP tools are available,
use them to read real data before reasoning about it.

## The object model

```
App ──1:1── ciProduct ──┬── ciWorkflows ──── ciBuildRuns ── ciBuildActions ──┬── ciIssues
                        │      │  ├─ xcodeVersion (ciXcodeVersions)          ├── ciTestResults
                        │      │  ├─ macOsVersion (ciMacOsVersions)          └── ciArtifacts
                        │      └─ repository (scmRepositories) ── scmGitReferences
                        └── primaryRepositories / additionalRepositories
```

- An app has an Xcode Cloud product only after someone sets up Xcode Cloud for it.
  `GET /v1/apps/{id}/ciProduct` 404s otherwise; `GET /v1/ciProducts?include=app`
  lists every product with its app.
- **There is no `GET /v1/ciWorkflows`.** List workflows per product with
  `GET /v1/ciProducts/{id}/workflows`, and find one by name in that list
  `[docs 2026-10-09]`.
- A build run's `actions` relationship has no `data`; fetch
  `GET /v1/ciBuildRuns/{id}/actions`, then each action's `issues` and `testResults`.

## Not in the API — say so, don't invent it

These exist in Xcode and the App Store Connect UI but have **no endpoint or field**
`[docs 2026-10-09]`:

| Setting | Where people change it |
|---|---|
| Workflow environment variables and secrets | Workflow → Environment section (Xcode or App Store Connect) |
| Shared environment variables | App Store Connect → app → Xcode Cloud → Settings → Shared Environment Variables; Xcode → Report navigator → Cloud → Control-click project → Manage Environment Variables |
| Post-actions (TestFlight distribution, notifications, App Store upload) | Workflow → Post-Actions |

You cannot read, write, or even list the names of these. A tool that "syncs
workflows" must hand the user a checklist for them. Post-actions do leave a trace:
each one runs as an extra action in a build run, e.g. `TestFlight Internal Testing -
iOS` with `actionType: TEST` `[live 2026-10-09]`. Details, the `ci_scripts`
conventions, and the predefined `CI_*` variables are in
[references/environment-and-scripts.md](references/environment-and-scripts.md).

## Changing a workflow safely

1. `GET /v1/ciWorkflows/{id}?include=xcodeVersion,macOsVersion` and keep the response.
2. Change only what you mean to change, starting from the remote attributes.
3. Send **every** action back with all its fields. `actions` is replaced as a whole
   `[inferred]`. An action you rebuild without `destination`, `testConfiguration`
   (test plan, test destinations), or `buildDistributionAudience` may lose them. When
   your local model lacks those fields, copy them from the remote action with the same
   `actionType` + `name`; fall back to position + type + platform.
4. For start conditions, `null` removes one; omitting the key leaves it as is
   `[inferred]` (JSON:API PATCH semantics). Decide per condition which you mean. There
   are seven conditions, not three: branch, pull request, tag, scheduled, manual
   branch, manual pull request, manual tag.
5. `xcodeVersion` and `macOsVersion` are PATCHable relationships; `product` and
   `repository` are fixed at creation. Pick a macOS version that the chosen Xcode
   version lists as compatible.
6. Diff your body against step 1 before sending, and show the user the diff.

Every field, enum, and the create request are in
[references/workflows.md](references/workflows.md).

## Reading build results

`GET /v1/ciProducts/{id}/buildRuns` or `/v1/ciWorkflows/{id}/buildRuns`, sorted
`-number`. These lists filter only by `filter[builds]` — not by status, branch, or
date — so filter client-side `[docs 2026-10-09]`. Then actions → issues (errors with
file and line) and test results (per-destination status). Artifact `downloadUrl`s
expire quickly; fetch a fresh one rather than storing it. Endpoints, enums, and a
"why did it fail" recipe: [references/build-runs.md](references/build-runs.md).

## Toolchains, repositories, icons

`GET /v1/ciXcodeVersions?include=macOsVersions` returns the available Xcode
versions, the compatible macOS versions, and the test devices and runtimes each Xcode
offers. `name` holds the readable version (`Xcode 26.6`); `version` is a build number
(`17F113`) `[live 2026-10-09]`. Repositories and branches: `GET /v1/ciProducts/{id}/primaryRepositories`,
then `GET /v1/scmRepositories/{id}/gitReferences`. App icons come from
`include=appStoreIcon` on `/v1/apps`. Recipes:
[references/catalog.md](references/catalog.md).
