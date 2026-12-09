# Xcode Cloud build runs: start, follow, diagnose

How to start a build, read its actions, issues, test results and artifacts, and explain a failure. All facts `[docs 2026-10-09]` unless tagged. Slugs in parentheses.

## Contents

- Endpoints
- CiBuildRun attributes
- CiBuildAction
- CiIssue
- CiTestResult
- CiArtifact
- Recipe: why did the latest build fail?
- Starting a build
- Following a run

## Endpoints

| Request | Query parameters |
|---|---|
| `GET /v1/ciProducts/{id}/buildRuns` (`get-v1-ciproducts-_id_-buildruns`) | `sort=number\|-number` (only sort key), `filter[builds]` (only filter), `limit` ≤ 200, `include` = `builds,workflow,product,sourceBranchOrTag,destinationBranch,pullRequest` |
| `GET /v1/ciWorkflows/{id}/buildRuns` (`get-v1-ciworkflows-_id_-buildruns`) | same |
| `GET /v1/ciBuildRuns/{id}` | `include` as above, no `limit`/`sort` |
| `GET /v1/ciBuildRuns/{id}/actions` | `limit` ≤ 200, `include=buildRun` |
| `GET /v1/ciBuildActions/{id}/issues` | `limit` ≤ 200 |
| `GET /v1/ciBuildActions/{id}/testResults` | `limit` ≤ 200 |
| `GET /v1/ciBuildActions/{id}/artifacts` | `limit` ≤ 200 |
| `GET /v1/ciArtifacts/{id}` | fresh `downloadUrl` |
| `POST /v1/ciBuildRuns` | start a build (below) |

`actions` cannot be `include`d on a build run; its relationship carries links only.
Build-run lists cannot be filtered by status, branch, workflow (beyond the path),
or date — page through with `sort=-number` and stop when you have enough. A workflow
with no build history returns an empty `data` array, not an error, and list pages
carry `meta.paging.nextCursor` but no `total` `[live 2026-10-09]`.

## CiBuildRun attributes (`cibuildrun/attributes-data.dictionary`)

| Attribute | Values |
|---|---|
| `number` | Xcode Cloud build number |
| `createdDate`, `startedDate`, `finishedDate` | date-time |
| `executionProgress` | `PENDING` `RUNNING` `COMPLETE` |
| `completionStatus` | `SUCCEEDED` `FAILED` `ERRORED` (Xcode Cloud internal error) `CANCELED` `SKIPPED` (e.g. superseded by auto-cancel) |
| `startReason` | `GIT_REF_CHANGE` `MANUAL` `MANUAL_REBUILD` `PULL_REQUEST_OPEN` `PULL_REQUEST_UPDATE` `SCHEDULE` |
| `cancelReason` | `AUTOMATICALLY_BY_NEWER_BUILD` `MANUALLY_BY_USER` |
| `isPullRequestBuild` | bool |
| `issueCounts` | `{analyzerWarnings, errors, testFailures, warnings}`; was `null` on every run and action checked, including one with 20 warnings `[live 2026-10-09]` — count issues yourself |
| `sourceCommit`, `destinationCommit` | `{commitSha, message, author, committer, webUrl}`; `author`/`committer` have only `displayName` and `avatarUrl` (no email). `destinationCommit` is for PR builds only |

Relationships: `workflow`, `product`, `sourceBranchOrTag` and `destinationBranch`
(scmGitReferences), `pullRequest` (scmPullRequests), `builds` (App Store Connect
builds the run produced — from archive actions `[inferred]`), `actions` (links only).

## CiBuildAction (`cibuildaction`)

`name` (e.g. `Archive - iOS`), `actionType` (`BUILD` `ANALYZE` `TEST` `ARCHIVE`),
`startedDate`, `finishedDate`, `issueCounts`, `executionProgress`, `completionStatus`,
`isRequiredToPass`. A build run fails when a required action fails.

Post-actions, absent from the workflow definition, do show up here: a workflow with
one ARCHIVE action produced a second build action named `TestFlight Internal Testing
- iOS` with `actionType: TEST` `[live 2026-10-09]`. Don't mistake it for a test run.

## CiIssue (`ciissue`)

`issueType` (`ERROR` `WARNING` `ANALYZER_WARNING` `TEST_FAILURE`), `message`,
`fileSource` `{path, lineNumber}` (no column), `category` (e.g. `Xcodebuild`).
`path` is a file URL inside the build machine's checkout, e.g.
`file:///Volumes/workspace/repository/App/Feature.swift`; strip that prefix to get a
repository path. `lineNumber` is `null` for project-level issues `[live 2026-10-09]`.

## CiTestResult (`citestresult`)

`className`, `name`, `status` (`SUCCESS` `FAILURE` `MIXED` `SKIPPED` `EXPECTED_FAILURE`),
`message`, `fileSource`, `destinationTestResults[]` of `{uuid, deviceName, osVersion, status, duration}`.
`MIXED` means it passed on some destinations and failed on others. The unit of
`duration` is not documented (likely seconds `[inferred]`).

## CiArtifact (`ciartifact`)

`fileType` (`LOG_BUNDLE` `RESULT_BUNDLE` `ARCHIVE` `ARCHIVE_EXPORT` `TEST_PRODUCTS`
`XCODEBUILD_PRODUCTS` `STAPLED_NOTARIZED_ARCHIVE`), `fileName`, `fileSize` (bytes),
`downloadUrl`. The URL is a pre-signed iCloud content link that downloads without the
API token `[live 2026-10-09]`; Apple says it is "only valid for a limited amount of
time" without saying how long. Logs are zipped bundles (~16 MB for one archive
action), not text — download and unzip to read them. An archive action produced six
artifacts: `LOG_BUNDLE`, `ARCHIVE`, `RESULT_BUNDLE`, and one `ARCHIVE_EXPORT` per
signing method (app-store, development, ad-hoc).

## Recipe: why did the latest build fail?

1. Find the product (`GET /v1/ciProducts?include=app`, match the app) and optionally
   the workflow (`GET /v1/ciProducts/{id}/workflows`, match by name).
2. `GET /v1/ciWorkflows/{id}/buildRuns?sort=-number&limit=20&include=sourceBranchOrTag`
   and take the first with `completionStatus` of `FAILED` or `ERRORED` (or the first
   overall if the user asked about "the last build").
3. `GET /v1/ciBuildRuns/{id}/actions`; keep actions whose `completionStatus` is not
   `SUCCEEDED`.
4. For each: `…/issues` (keep `ERROR` first) and, for test actions, `…/testResults`
   (keep `FAILURE` and `MIXED`).
5. Report: build number, branch or PR, start reason, each failed action with its
   errors as `path:line message`, failing tests as `Class.test — message (device, OS)`.
   `ERRORED` points at Xcode Cloud itself, not the code — say so.
6. If issues are empty but the action failed, the cause is in the log bundle (often a
   `ci_scripts` failure, which produces no issue entry `[inferred]`); offer its
   artifact download URL.
7. A run can be `FAILED` with `startedDate: null` and **no actions at all** — it ended
   about ten seconds after creation `[live 2026-10-09]`. The API then has no issues,
   tests, or logs; the reason is only on the build page in App Store Connect or Xcode.
   Say so rather than reporting "no errors found".

## Starting a build (`post-v1-cibuildruns`)

Body fields `[docs 2026-11-09]`: `attributes.clean` (bool, optional) and one of the
relationships `workflow` (`ciWorkflows`), `buildRun` (`ciBuildRuns`, rebuild),
`pullRequest` (`scmPullRequests`) with `sourceBranchOrTag` (`scmGitReferences`) for
branch or tag builds. The response is 201 with the new build run.

```json
{ "data": { "type": "ciBuildRuns", "attributes": { "clean": false },
  "relationships": {
    "workflow":          { "data": { "type": "ciWorkflows", "id": "…" } },
    "sourceBranchOrTag": { "data": { "type": "scmGitReferences", "id": "…" } }
  } } }
```

Use `buildRun` instead of `workflow` to rebuild an existing run, or `pullRequest` for a
PR build. Which combinations the server accepts is not stated; read the 409 and 422
`detail` if one is refused `[inferred]`. This starts real CI work and uses compute
hours; confirm with the user first.

## Following a run

A run takes minutes to over an hour, longer than a foreground shell may live. Read it no
faster than once a minute (`requests.md` §Rate limits). When the agent can run a
background command, run one loop that ends on the final state or on an error, and carry
on when its completion notice arrives:

```sh
for _ in $(seq 120); do
  sleep 60
  out=$(node <plugin root>/scripts/asc.mts GET '/v1/ciBuildRuns/<id>') || { echo "$out"; break; }
  echo "$out" | grep -qE '"executionProgress": "COMPLETE"' && { echo "$out"; break; }
done
```

If the 120 reads end with no final state, start the loop again. For the TestFlight build,
read `/v1/builds/<id>` and match `'"processingState": "(VALID|FAILED|INVALID)"'`
instead. Without background commands, read it with `get_build_run` (or
`GET /v1/builds/<id>`) once per turn, no faster than once a minute, and tell the user the
state each time. Never wait with a sleep in the foreground.
