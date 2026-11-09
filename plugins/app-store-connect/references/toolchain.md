# Apps, Xcode Cloud products, toolchains, icons

How to find an app's Xcode Cloud product, pick an Xcode and macOS version pair, and fetch app icons. `[docs 2026-10-09]` unless tagged.

## The object model

```
App ──1:1── ciProduct ──┬── ciWorkflows ──── ciBuildRuns ── ciBuildActions ──┬── ciIssues
                        │      │  ├─ xcodeVersion (ciXcodeVersions)          ├── ciTestResults
                        │      │  ├─ macOsVersion (ciMacOsVersions)          └── ciArtifacts
                        │      └─ repository (scmRepositories) ── scmGitReferences
                        └── primaryRepositories / additionalRepositories
```

An app has an Xcode Cloud product only after someone sets up Xcode Cloud for it.
`GET /v1/apps/{id}/ciProduct` 404s otherwise; `GET /v1/ciProducts?include=app` lists
every product with its app.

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

`attributes.name` is the readable release (`Xcode 26.6`, `Xcode 27.2 beta 2`,
`macOS Tahoe 26.5.1`) and `attributes.version` is Apple's **build number** (`17F113`,
`25F80`), not `26.6` `[live 2026-10-09]`. Match what a user says against `name`, and
send the resource `id` in relationships.

The aliases **Latest Release** and **Latest Beta or Release** are entries in both
lists, each with its own `id` and with `version` set to the build they currently
resolve to `[live 2026-10-09]`. Custom aliases a team creates are not listed (`xcode/sharing-custom-aliases-across-xcode-cloud-workflows`).

Each Xcode version lists its compatible macOS versions in
`relationships.macOsVersions.data` (resolve via `included[]`, type `ciMacOsVersions`).
The reverse listing is `GET /v1/ciMacOsVersions?include=xcodeVersions`. Sort by the
release number inside `name`; neither field sorts correctly as a plain string.

`testDestinations[]` on a version is nested and large (126 entries for Xcode 26.6,
124 `SIMULATOR` and 2 `MAC` `[live 2026-10-09]`):
`{deviceTypeName, deviceTypeIdentifier, kind, availableRuntimes[{runtimeName, runtimeIdentifier}]}`.
A workflow test action's `testDestinations[]` is flat — one device plus one runtime
per entry. Expand one device × one runtime per entry when building an action.

## App icons

```
GET /v1/apps?include=appStoreIcon&fields[apps]=name,bundleId,appStoreIcon&fields[buildIcons]=iconAsset&limit=200
```

The icon is in `included[]` (type `buildIcons`) matched by
`relationships.appStoreIcon.data.id`; `attributes.iconAsset` is an ImageAsset
`{templateUrl, width, height}` (1024×1024 for App Store icons). Apps that never
uploaded a build have no icon, and many others return none either; show a
placeholder.

The template looks like `https://is1-ssl.mzstatic.com/image/thumb/…/{w}x{h}bb.{f}`:
the crop code is already part of it (`bb` and `ia` both occur) and there is no
`{c}` placeholder. Replace `{w}`, `{h}` with the pixel size and `{f}` with `png`; the
CDN serves it without authentication `[live 2026-10-09]`.

Alternative, one request per app:
`GET /v1/builds?filter[app]={id}&sort=-uploadedDate&limit=1&fields[builds]=iconAssetToken`.
