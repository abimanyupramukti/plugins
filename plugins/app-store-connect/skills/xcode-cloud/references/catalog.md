# Apps, products, toolchains, repositories, icons

`[docs 2026-10-09]` unless tagged.

## Apps and products

| Request | Use |
|---|---|
| `GET /v1/apps?fields[apps]=name,bundleId&limit=200` | All apps; `filter[bundleId]=com.example.app` finds one |
| `GET /v1/apps?include=ciProduct` | Apps with their Xcode Cloud product, when set up |
| `GET /v1/ciProducts?include=app&limit=200` | Every Xcode Cloud product; `filter[app]`, `filter[productType]` (`APP` \| `FRAMEWORK`) |
| `GET /v1/apps/{id}/ciProduct` | One app's product; 404 when Xcode Cloud is not set up |

`ciProducts` attributes are only `name`, `createdDate`, `productType`. A product can
also be a framework with no app.

## Xcode and macOS versions

```
GET /v1/ciXcodeVersions?include=macOsVersions&limit=200&limit[macOsVersions]=50
```

Each Xcode version: `version` (e.g. `16.4`), `name`, `testDestinations[]`, and
compatible macOS versions in `relationships.macOsVersions.data` (resolve via
`included[]`, type `ciMacOsVersions`, attributes `version`, `name`). The reverse
listing is `GET /v1/ciMacOsVersions?include=xcodeVersions`.

`testDestinations[]` on a version is nested:
`{deviceTypeName, deviceTypeIdentifier, kind: SIMULATOR|MAC, availableRuntimes[{runtimeName, runtimeIdentifier}]}`.
A workflow test action's `testDestinations[]` is flat — one device plus one runtime
per entry. Expand one device × one runtime per entry when building an action.

Sort versions numerically (`16.10` > `16.9`); string sorting is wrong.

## Repositories and branches

| Request | Returns |
|---|---|
| `GET /v1/ciProducts/{id}/primaryRepositories` | `scmRepositories`: `ownerName`, `repositoryName`, `httpCloneUrl`, `sshCloneUrl`, `lastAccessedDate`; `include=scmProvider,defaultBranch` |
| `GET /v1/ciProducts/{id}/additionalRepositories` | Other repositories the product may clone |
| `GET /v1/scmRepositories/{id}/gitReferences?limit=200` | `scmGitReferences`: `name`, `canonicalName` (`refs/heads/…`), `kind` (`BRANCH` \| `TAG`), `isDeleted` |
| `GET /v1/scmRepositories/{id}/pullRequests` | Open and closed PRs Xcode Cloud knows about |

Skip `isDeleted: true` references. These IDs are what a build run's
`sourceBranchOrTag` and a manual build's request body expect.

## App icons

```
GET /v1/apps?include=appStoreIcon&fields[apps]=name,bundleId,appStoreIcon&fields[buildIcons]=iconAsset&limit=200
```

The icon is in `included[]` (type `buildIcons`) matched by
`relationships.appStoreIcon.data.id`; `attributes.iconAsset` is an ImageAsset
`{templateUrl, width, height}`. Fill the template: `{w}` and `{h}` with pixel size (≤
`width`/`height`), `{c}` with `bb`, `{f}` with `png`. The `{c}`/`{f}` values follow
Apple's usual CDN convention and are not documented on the `imageasset` page
`[inferred]`. Apps that never uploaded a build have no icon; show a placeholder. If
`include=appStoreIcon` returns 400 for an account, retry without it.

Alternative, one request per app:
`GET /v1/builds?filter[app]={id}&sort=-uploadedDate&limit=1&fields[builds]=iconAssetToken`.
