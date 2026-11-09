# App media: the App Asset Library

How to upload screenshots, app previews and other marketing media, place them on a version localization, and read the valid sizes. All facts `[docs 2026-11-09]` unless tagged. Read from: `understanding-the-app-asset-library`, `uploading-and-managing-image-assets`, `uploading-and-managing-video-assets`, `placing-assets-on-your-app-store-surfaces`, `discovering-asset-specifications`, `migrating-to-the-app-asset-library`, `app-store-connect-api-4-5-1-release-notes`, and the enum pages `appassetlibrarydisplayclass`, `appassetlibraryplacementtype`, `appassetlibraryassetstate`.

## Model and roles

Each app has one asset library (`GET /v1/apps/{id}/assetLibrary`, note the `appAssetLibraries`
id). You upload an image or video once, then create placements that put it on a surface: an
App Store version localization, a custom product page localization, an in-app event
localization or an experiment treatment localization. Needed role: `ACCOUNT_HOLDER`, `ADMIN`
or `APP_MANAGER`. Asset `category`: `APP_SCREENSHOTS_AND_PREVIEWS` or `CREATIVE_ASSETS`.
Asset `state` runs `AWAITING_UPLOAD` → `UPLOAD_COMPLETE` → `PREPARE_FOR_SUBMISSION`, then
the review states; `FAILED` (see `stateDetails`), `REJECTED` and `ARCHIVED` sit outside it.

## Read the specifications

`GET /v1/appAssetLibraryRefData` holds six parallel arrays: `features`,
`placementProfileGroups`, `imageSpecs`, `videoSpecs`, `placementTypes`, `displayClasses`.
Request one with `?fields[appAssetLibraryRefData]=imageSpecs`; filter with
`filter[features]`, `filter[placementTypes]`, `filter[placementProfileGroups]`,
`filter[specs]`. Do not hard-code group ids: they are strings, not an enum. Screenshot and
preview dimensions are exact (min equals max), so resize before reserving. App Store
version limits per group: 10 screenshots, 3 app previews, 1 product page header asset.
The display class `IPHONE_DUO` (4.5.1) targets iPhone Duo; its groups and screen sizes come
from the ref data.

## Upload an image or video

1. Reserve: `POST /v1/appAssetLibraryImages` (or `…Videos`) with `fileName`, `fileSize`
   (bytes), `category`, optional `referenceName`, and `relationships.assetLibrary`. The
   response has `state: AWAITING_UPLOAD` and `uploadOperations` (`method`, `url`, `length`,
   `offset`, `requestHeaders`).
2. Transfer each byte range to its operation `url` with that `method` and `requestHeaders`.
3. Commit: `PATCH /v1/appAssetLibraryImages/{id}` with `attributes.uploaded: true`. No
   checksum is sent; the commit fails if the bytes do not match the declared `fileSize`.
4. Poll `GET /v1/appAssetLibraryImages/{id}` until `state` is `PREPARE_FOR_SUBMISSION`.

Videos also take `previewFrameTimeCode`, which sets the still shown before playback for
every placement of that video. The binary is immutable after commit: to change the picture,
upload a new asset and replace the placements. `archived: true` retires an approved asset
(409 `STATE_ERROR.INVALID_ASSET_STATE` otherwise); `DELETE` removes it (204).
`filter[state]=AWAITING_UPLOAD` finds abandoned reservations.

## Place the asset

`POST /v1/appAssetLibraryPlacements` with `attributes.placementType` (for example
`APP_SCREENSHOT`, `APP_PREVIEW`, `PRODUCT_PAGE_HEADER_ASSET`, `EVENT_CARD_ASSET`),
`attributes.placementGroup` (for example `IPHONE_DYNAMIC_ISLAND_LARGE_PROFILE`), exactly one
of `relationships.image` / `relationships.video`, and exactly one target such as
`relationships.appStoreVersionLocalization`. The type, group and asset category must
agree and the parent version must still be editable, or the request is refused. Read a
localization's placements with `GET /v1/appStoreVersionLocalizations/{id}/placements`.

## Order placements

`POST /v1/appAssetLibraryPlacementOrderingRequests` with `attributes.placementGroup`, the
target localization relationship and `relationships.orderedPlacements` (a list of
`appAssetLibraryPlacements` ids in display order).

## Deprecated screenshot and preview sets

App Screenshot Sets, App Screenshots, App Preview Sets and App Previews (and the in-app
event screenshot and video clip resources) are deprecated since 4.5.1. Do not build new
code on them; `migrating-to-the-app-asset-library` maps the old flow to the new one.
