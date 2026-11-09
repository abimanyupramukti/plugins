# App Store versions: create, localize, attach a build, release

How to create an App Store version, set its release notes and other text, attach a build, choose how it is released and phase the rollout. All facts `[docs 2026-11-09]` unless tagged. Read from: `app-store-versions`, `post-v1-appstoreversions`, `patch-v1-appstoreversions-_id_`, `appstoreversion/attributes-data.dictionary`, `appstoreversionstate`, `appversionstate`, `app-store-version-localizations`, `appstoreversionlocalization/attributes-data.dictionary`, `patch-v1-appstoreversions-_id_-relationships-build`, `app-store-version-phased-releases`, `post-v1-appstoreversionreleaserequests`.

## Find or create the version

List with `GET /v1/apps/{id}/appStoreVersions` (filter by version and state with
`fetch-doc get-v1-apps-_id_-appstoreversions`). Create with `POST /v1/appStoreVersions`:

```json
{ "data": { "type": "appStoreVersions",
  "attributes": { "platform": "IOS", "versionString": "2.4.0", "releaseType": "MANUAL" },
  "relationships": { "app": { "data": { "type": "apps", "id": "…" } } } } }
```

`platform` and `versionString` are required; `app` is a required relationship. Optional
on create: `copyright`, `earliestReleaseDate`, `releaseType`, `reviewType`, `usesIdfa`,
`build`, `appStoreVersionLocalizations`. `platform` is `IOS`, `MAC_OS`, `TV_OS` or
`VISION_OS`. PATCH accepts the same fields except `platform`, plus `downloadable`.
`DELETE /v1/appStoreVersions/{id}` removes a version.

## States

Read `attributes.appVersionState`; `appStoreState` is deprecated. Values: `PREPARE_FOR_SUBMISSION`,
`READY_FOR_REVIEW`, `WAITING_FOR_REVIEW`, `IN_REVIEW`, `PENDING_APPLE_RELEASE`,
`PENDING_DEVELOPER_RELEASE`, `PROCESSING_FOR_DISTRIBUTION`, `READY_FOR_DISTRIBUTION`,
`ACCEPTED`, `REJECTED`, `METADATA_REJECTED`, `INVALID_BINARY`, `DEVELOPER_REJECTED`,
`WAITING_FOR_EXPORT_COMPLIANCE`, `REPLACED_WITH_NEW_VERSION`. Apple says a placement cannot be added to an App
Store version that is already approved (`placing-assets-on-your-app-store-surfaces`), so
edit a version only while it is `PREPARE_FOR_SUBMISSION` `[inferred]`.

## Localizations

One `appStoreVersionLocalizations` resource per locale. List with
`GET /v1/appStoreVersions/{id}/appStoreVersionLocalizations`; create with
`POST /v1/appStoreVersionLocalizations`; change with `PATCH /v1/appStoreVersionLocalizations/{id}`.

| Attribute | Holds |
|---|---|
| `locale` | Required on create (`en-US`; `managing-metadata-in-your-app-by-using-locale-shortcodes`) |
| `whatsNew` | The release notes users see for this version |
| `promotionalText` | Promotional text |
| `description`, `keywords` | Store description and keywords |
| `marketingUrl`, `supportUrl` | URIs |

The create body relates the localization to its version
(`relationships.appStoreVersion`, type `appStoreVersions`). Screenshots and previews attach
through placements (`placements` relationship), not these attributes; see App Asset Library
(`understanding-the-app-asset-library`).

## Attach a build

`PATCH /v1/appStoreVersions/{id}/relationships/build` with
`{"data":{"type":"builds","id":"<build id>"}}` returns 204. The build is the one customers
install. Pick a build with `processingState` `VALID` (`get-v1-builds`).

## Release type

`attributes.releaseType`: `MANUAL`, `AFTER_APPROVAL` or `SCHEDULED`; for `SCHEDULED` set
`earliestReleaseDate` (date-time). After approval a `MANUAL` version waits in
`PENDING_DEVELOPER_RELEASE`; `POST /v1/appStoreVersionReleaseRequests` with
`relationships.appStoreVersion` releases it. Apple: "You can't cancel this request."

## Phased release

`POST /v1/appStoreVersionPhasedReleases` with `relationships.appStoreVersion` (and optional
`attributes.phasedReleaseState`) enables it. `PATCH /v1/appStoreVersionPhasedReleases/{id}`
with `phasedReleaseState` pauses, resumes or releases to everyone immediately; states are
`INACTIVE`, `ACTIVE`, `PAUSED`, `COMPLETE`. `DELETE` cancels a phased release. Attributes
read back: `currentDayNumber`, `startDate`, `totalPauseDuration`. Which `phasedReleaseState`
value maps to pause, resume or release-now is not spelled out `[inferred]`: `PAUSED`,
`ACTIVE`, `COMPLETE` respectively.
