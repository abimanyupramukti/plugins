# TestFlight: builds, groups, testers, what to test, beta review

How to find a processed build, give it to a beta group with test notes, manage groups and testers, and send a build to external beta review. All facts `[docs 2026-11-09]` unless tagged. Read from: `prerelease-versions-and-beta-testers`, `builds`, `get-v1-builds`, `build/attributes-data.dictionary`, `beta-groups`, `beta-testers`, `beta-build-localizations`, `beta-app-review-submissions`, `build-beta-details`, `post-v1-betaappreviewsubmissions`, `externalbetastate`, `internalbetastate`, `betareviewstate`.

## Find the build

`GET /v1/builds?filter[app]=<id>&sort=-uploadedDate&limit=10`. Other filters:
`filter[processingState]`, `filter[expired]`, `filter[version]`, `filter[preReleaseVersion.version]`,
`filter[betaGroups]`, `filter[appStoreVersion]`. A build is usable once `processingState`
is `VALID` (others: `PROCESSING`, `FAILED`, `INVALID`). `expired` and `expirationDate`
say whether it can still be tested; `PATCH /v1/builds/{id}` with `expired: true` expires it.
`GET /v1/builds/{id}/buildBetaDetail` shows `internalBuildState` and `externalBuildState`
(`READY_FOR_BETA_TESTING`, `IN_BETA_TESTING`, `READY_FOR_BETA_SUBMISSION`,
`WAITING_FOR_BETA_REVIEW`, `IN_BETA_REVIEW`, `BETA_APPROVED`, `BETA_REJECTED`,
`MISSING_EXPORT_COMPLIANCE`, `EXPIRED`, …). A build an Xcode Cloud run produced is linked
from the build run's `builds` relationship `[inferred]` (`cibuildrun`).

## Groups

`GET /v1/apps/{id}/betaGroups` lists them; `attributes.isInternalGroup` tells internal from
external. Create with `POST /v1/betaGroups`: required `attributes.name` and
`relationships.app`; optional `isInternalGroup`, `hasAccessToAllBuilds`, `publicLinkEnabled`,
`publicLinkLimit`, `publicLinkLimitEnabled`, `feedbackEnabled`, and initial `betaTesters` and
`builds` relationships. `PATCH /v1/betaGroups/{id}` changes the name, public link and
feedback settings (not `isInternalGroup`). `DELETE /v1/betaGroups/{id}` deletes the group
and removes its testers' access to the associated builds.

## Testers

Create with `POST /v1/betaTesters`: required `attributes.email`; optional `firstName`,
`lastName`, and `betaGroups` or `builds` relationships. Add to groups with
`POST /v1/betaGroups/{id}/relationships/betaTesters` (`{"data":[{"type":"betaTesters","id":"…"}]}`);
remove with `DELETE` on the same path. `DELETE /v1/betaTesters/{id}` removes the
tester's ability to test all apps. `DELETE /v1/apps/{id}/relationships/betaTesters` removes
named testers from all groups and builds of one app. Individual build access is
`POST` / `DELETE /v1/builds/{id}/relationships/individualTesters`.

One create takes one group: a `betaGroups` relationship with more than one item returns
409 `ENTITY_ERROR.RELATIONSHIP.INVALID`. To put a person in groups of several apps, send a
create per app with that app's group. Adding the existing tester id to an internal group
of another app through the relationships path fails with 409 `STATE_ERROR` ("Tester(s)
cannot be assigned"); a create by email with that group works and links the same person.

An internal group takes only App Store Connect users. If `GET /v1/users?filter[username]=<email>`
finds no one, the person needs a user account first: `POST /v1/userInvitations` (needs an
Admin key; required `email`, `firstName`, `lastName`, `roles`; `allAppsVisible: false` with a
`visibleApps` relationship limits the apps they see). Add them to the group after they
accept, when the same `GET` finds them; they may have changed their name on accepting, so
read it from there. Otherwise only an external group can take them.

## Give a build to a group

`POST /v1/betaGroups/{id}/relationships/builds` with `{"data":[{"type":"builds","id":"…"}]}`;
remove with `DELETE` on the same path. The same grant is available from the build side:
`POST /v1/builds/{id}/relationships/betaGroups`.

## What to test

`betaBuildLocalizations` carry the "What to Test" text per locale. Create with
`POST /v1/betaBuildLocalizations`: required `attributes.locale` and `relationships.build`;
optional `attributes.whatsNew`. `PATCH /v1/betaBuildLocalizations/{id}` changes it; `GET
/v1/builds/{id}/betaBuildLocalizations` lists them. `whatsNew` here is test notes, not the
App Store release notes (`appstoreversionlocalization`). `buildBetaDetails.autoNotifyEnabled`
controls whether testers are notified.

## External beta review

External groups need the build approved by beta app review `[inferred]` from the
`externalBuildState` values. `POST /v1/betaAppReviewSubmissions` with `relationships.build`
submits it. Apple: before submitting, every `betaAppLocalizations` entry needs a description
(`get-v1-apps-_id_-betaapplocalizations`; change with `patch-v1-betaapplocalizations-_id_`).
Read progress with `GET /v1/builds/{id}/betaAppReviewSubmission`: `betaReviewState` is
`WAITING_FOR_REVIEW`, `IN_REVIEW`, `REJECTED` or `APPROVED`, plus `submittedDate`.
