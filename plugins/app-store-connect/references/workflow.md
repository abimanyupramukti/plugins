# Xcode Cloud workflows (ciWorkflows)

Endpoints, attributes, start conditions, actions, create and safe update for Xcode Cloud workflows. **Read before you write:** workflow updates replace whole arrays and objects, and some settings are not in the API at all, so code that builds a workflow from scratch and PATCHes it silently erases settings it did not know about.

Sources: Apple docs JSON `[docs 2026-10-09]`, re-read `[docs 2026-11-09]`, and the OpenAPI spec v4.5.1 (marked
`[spec 2026-10-08]`) for required and nullable flags. Page slugs are in parentheses;
print any of them with `fetch-doc.mts` (`docs-lookup` explains how).

## Contents

1. Endpoints
2. Top-level attributes
3. Start conditions
4. Actions
5. Relationships and toolchain pairing
6. Creating a workflow
7. Updating without losing data
8. Example: a full workflow body
9. Not in the API

## 1. Endpoints

| Request | Notes |
|---|---|
| `GET /v1/ciProducts/{id}/workflows` | The only way to list. `limit` max 200; `include` = `product,repository,xcodeVersion,macOsVersion` |
| `GET /v1/ciWorkflows/{id}` | Same `include` and `fields[...]`, no `limit` |
| `POST /v1/ciWorkflows` | Create (section 6) |
| `PATCH /v1/ciWorkflows/{id}` | Update (section 7) |
| `DELETE /v1/ciWorkflows/{id}` | Delete; irreversible |
| `GET /v1/ciWorkflows/{id}/repository` | `include` = `scmProvider,defaultBranch` |
| `GET /v1/ciWorkflows/{id}/buildRuns` | See `get-v1-ciworkflows-_id_-buildruns` |

There is **no** `GET /v1/ciWorkflows` collection endpoint.

## 2. Top-level attributes (`ciworkflow/attributes-data.dictionary`)

| Attribute | Type | Create | Update |
|---|---|---|---|
| `name` | string | required | optional |
| `description` | string | required | optional |
| `isEnabled` | bool | required | optional |
| `clean` | bool — clean build | required | optional |
| `containerFilePath` | string — relative path to `.xcodeproj` / `.xcworkspace` | required | optional |
| `actions` | [CiAction] | required | optional, **replaced as a whole** `[inferred]` |
| `isLockedForEditing` | bool — edits restricted | optional | optional |
| `lastModifiedDate` | date-time | read-only | read-only |
| seven `*StartCondition` attributes | section 3 | optional, nullable | optional, nullable |

Required/optional per `[spec 2026-10-08]`. A GET returns all seven condition keys,
with `null` for the ones not configured `[live 2026-10-09]`.

## 3. Start conditions

Shared types:

| Type | Fields |
|---|---|
| CiBranchPatterns / CiTagPatterns | `isAllMatch` bool (true → `patterns` ignored); `patterns[]` of `{pattern, isPrefix}` |
| CiFilesAndFoldersRule | `mode`: `START_IF_ANY_FILE_MATCHES` \| `DO_NOT_START_IF_ALL_FILES_MATCH`; `matchers[]` of `{directory, fileExtension, fileName}` |

| Attribute | Fields | UI name |
|---|---|---|
| `branchStartCondition` | `source` (branch patterns), `filesAndFoldersRule`, `autoCancel` | Branch Changes |
| `pullRequestStartCondition` | `source`, `destination` (branch patterns), `filesAndFoldersRule`, `autoCancel` | Pull Request Changes |
| `tagStartCondition` | `source` (tag patterns), `filesAndFoldersRule`, `autoCancel` | Tag Changes |
| `scheduledStartCondition` | `source` (branch patterns), `schedule` | On a Schedule |
| `manualBranchStartCondition` | `source` only | Manual start (branch) |
| `manualPullRequestStartCondition` | `source`, `destination` only | Manual start (pull request) |
| `manualTagStartCondition` | `source` (tag patterns) only | Manual start (tag) |

`schedule`: `frequency` (`HOURLY` \| `DAILY` \| `WEEKLY`), `days[]` (`SUNDAY` … `SATURDAY`),
`hour`, `minute` (integers), `timezone` (string; format not documented — copy one from
a real response). Scheduled and manual conditions have no `autoCancel` and no
`filesAndFoldersRule`.

Code that models only branch / PR / tag will **show** a scheduled or manual workflow
as having no trigger, and may delete those conditions on save.

## 4. Actions (`ciaction`)

| Field | Values | Applies to |
|---|---|---|
| `actionType` | `BUILD` `ANALYZE` `TEST` `ARCHIVE` | all |
| `name` | string, e.g. `Archive - iOS` | all |
| `scheme` | string | all |
| `platform` | `IOS` `MACOS` `TVOS` `WATCHOS` `VISIONOS` | all |
| `isRequiredToPass` | bool | all |
| `destination` | `ANY_IOS_DEVICE` `ANY_IOS_SIMULATOR` `ANY_MAC` `ANY_MAC_CATALYST` `ANY_TVOS_DEVICE` `ANY_TVOS_SIMULATOR` `ANY_WATCHOS_DEVICE` `ANY_WATCHOS_SIMULATOR` `ANY_VISIONOS_DEVICE` `ANY_VISIONOS_SIMULATOR` | build, analyze, test |
| `buildDistributionAudience` | `INTERNAL_ONLY` \| `APP_STORE_ELIGIBLE` — archive eligibility, **not** the TestFlight post-action | archive |
| `testConfiguration` | `{kind, testPlanName?, testDestinations[]}` — "only set this field for test actions" | test |

`testConfiguration.kind`: `USE_SCHEME_SETTINGS` \| `SPECIFIC_TEST_PLANS` (then
`testPlanName` is the plan's name without `.xctestplan`, e.g. `UnitTests`
`[live 2026-10-09]`). Each `testDestinations[]`
entry is flat: `{kind: SIMULATOR|MAC, deviceTypeName, deviceTypeIdentifier, runtimeName, runtimeIdentifier}`.
Build the list from `ciXcodeVersions.testDestinations` (`get-v1-cixcodeversions`): pick a device, then
one of its `availableRuntimes`. Destinations chosen in the UI can also be aliases
that appear in no version's list, e.g. `{"deviceTypeName": "Recommended iPhones",
"deviceTypeIdentifier": "recommended_iphones", "runtimeName": "Latest from Selected
Xcode (iOS 16.4)", "runtimeIdentifier": "default", "kind": "SIMULATOR"}`
`[live 2026-10-09]` — carry them over unchanged.

Real TEST and ARCHIVE actions came back with `destination: null` `[live 2026-10-09]`,
so do not assume a destination is always set.

The schema marks every action field optional and does not enforce which fields go
with which action type; the "applies to" column is from the field descriptions.

## 5. Relationships and toolchain pairing

| Relationship | Type | Create | Update |
|---|---|---|---|
| `product` | ciProducts | required | not accepted |
| `repository` | scmRepositories | required | not accepted |
| `xcodeVersion` | ciXcodeVersions | required | accepted |
| `macOsVersion` | ciMacOsVersions | required | accepted |

Relationships take IDs, not version strings. Resolve "Xcode 26.6" by listing
`GET /v1/ciXcodeVersions?include=macOsVersions` and matching `attributes.name`;
`attributes.version` is a build number such as `17F113` `[live 2026-10-09]`. The
Latest Release and Latest Beta or Release aliases are listed entries with their own
IDs. Only send a macOS version that appears in the chosen Xcode version's
`relationships.macOsVersions` — the pair must be compatible.

The UI also has **custom aliases**: a named Xcode or macOS version shared by several
workflows (`xcode/sharing-custom-aliases-across-xcode-cloud-workflows`). The API has
no alias object `[docs 2026-10-09]`. A workflow can come back with
`"xcodeVersion": {"data": null}` or `"macOsVersion": {"data": null}`
`[live 2026-10-09]`; a custom alias is the likely cause `[inferred]`. Whether a PATCH
of that relationship detaches the workflow from its alias is unverified — warn the
user before changing versions on such a workflow.

## 6. Creating a workflow

```json
{
  "data": {
    "type": "ciWorkflows",
    "attributes": { "name": "…", "description": "…", "isEnabled": true, "clean": false,
                    "containerFilePath": "App.xcodeproj", "actions": [ … ],
                    "branchStartCondition": { … } },
    "relationships": {
      "product":      { "data": { "type": "ciProducts",      "id": "…" } },
      "repository":   { "data": { "type": "scmRepositories", "id": "…" } },
      "xcodeVersion": { "data": { "type": "ciXcodeVersions", "id": "…" } },
      "macOsVersion": { "data": { "type": "ciMacOsVersions", "id": "…" } }
    }
  }
}
```

The repository ID comes from `GET /v1/ciProducts/{id}/primaryRepositories`. A
created workflow has no environment variables and no post-actions; tell the user to
add them in the UI (section 9).

## 7. Updating without losing data

PATCH body: `{"data": {"type": "ciWorkflows", "id": "…", "attributes": {…}, "relationships": {…}}}`.

Whether PATCH merges nested objects or replaces them is not documented. Assume
replace `[inferred]` and work from the current remote state:

1. GET the workflow with `include=xcodeVersion,macOsVersion`.
2. For each action you send, start from the matching remote action — same
   `actionType` and `name`; if names changed, same position, type and platform — and
   overlay your changes. Keep `destination`, `testConfiguration`, and
   `buildDistributionAudience` from the remote action unless you mean to change them.
3. For each of the seven start conditions, decide: send an object (set), send
   `null` (remove), or omit the key (leave unchanged `[inferred]`). Code that always
   sends `null` for conditions it does not model deletes them.
4. Send `xcodeVersion` / `macOsVersion` only when changing them, and only as a
   compatible pair.
5. Before sending, diff the outgoing attributes against the GET response and show
   the user what changes.
6. After sending, GET again and compare; this is how you learn what the server kept.

Environment variables and post-actions are untouched by PATCH, because the API has
no field for them.

## 8. Example: a full workflow body (as returned by GET)

```json
{
  "name": "Pull Request",
  "description": "Build and test every PR into main",
  "isEnabled": true,
  "clean": false,
  "containerFilePath": "App.xcodeproj",
  "isLockedForEditing": false,
  "pullRequestStartCondition": {
    "source": { "isAllMatch": true, "patterns": [] },
    "destination": { "isAllMatch": false, "patterns": [{ "pattern": "main", "isPrefix": false }] },
    "filesAndFoldersRule": {
      "mode": "DO_NOT_START_IF_ALL_FILES_MATCH",
      "matchers": [{ "directory": "docs", "fileExtension": "", "fileName": "" }]
    },
    "autoCancel": true
  },
  "actions": [
    {
      "actionType": "TEST", "name": "Test - iOS", "scheme": "App", "platform": "IOS",
      "isRequiredToPass": true, "destination": "ANY_IOS_SIMULATOR",
      "testConfiguration": {
        "kind": "SPECIFIC_TEST_PLANS", "testPlanName": "UnitTests",
        "testDestinations": [{
          "kind": "SIMULATOR",
          "deviceTypeName": "iPhone 16", "deviceTypeIdentifier": "com.apple.CoreSimulator.SimDeviceType.iPhone-16",
          "runtimeName": "iOS 18.4", "runtimeIdentifier": "com.apple.CoreSimulator.SimRuntime.iOS-18-4"
        }]
      }
    }
  ]
}
```

Values here are illustrative; shapes follow the docs. Copy identifiers from a real
`ciXcodeVersions` response rather than from this example.

## 9. Not in the API

These exist in Xcode and the App Store Connect UI but have **no endpoint or field**
`[docs 2026-10-09]`. Say so; do not invent one:

| Setting | Where people change it |
|---|---|
| Workflow environment variables and secrets | Workflow → Environment section (Xcode or App Store Connect) |
| Shared environment variables | App Store Connect → app → Xcode Cloud → Settings → Shared Environment Variables; Xcode → Report navigator → Cloud → Control-click project → Manage Environment Variables |
| Post-actions (TestFlight distribution, notifications, App Store upload) | Workflow → Post-Actions |

You cannot read, write, or even list the names of these. A tool that "syncs
workflows" must hand the user a checklist for them. Post-actions do leave a trace:
each one runs as an extra action in a build run, e.g. `TestFlight Internal Testing -
iOS` with `actionType: TEST` `[live 2026-10-09]`. For variables, secrets and
`ci_scripts`, fetch `xcode/environment-variable-reference` and
`xcode/writing-custom-build-scripts`.
