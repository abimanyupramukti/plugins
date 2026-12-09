# Review submissions: send a version to App Review

How to put items in a review submission, submit it, read its state, cancel it, and set the App Review contact and demo account. All facts `[docs 2026-11-09]` unless tagged. Read from: `review-submissions`, `review-submission-items`, `post-v1-reviewsubmissions`, `patch-v1-reviewsubmissions-_id_`, `get-v1-reviewsubmissions`, `reviewsubmission/attributes-data.dictionary`, `reviewsubmissionitem/attributes-data.dictionary`, `app-store-review-details`, `appstorereviewdetailcreaterequest`.

## Create the submission

`POST /v1/reviewSubmissions` with `relationships.app` (`apps`); `attributes.platform` is no
longer required. Response 201.

```json
{ "data": { "type": "reviewSubmissions",
  "relationships": { "app": { "data": { "type": "apps", "id": "…" } } } } }
```

List an app's submissions with `GET /v1/reviewSubmissions?filter[app]=<id>` (`filter[app]` is
required; also `filter[state]`, `filter[platform]`, `include=items,appStoreVersionForReview`;
`limit` max 200). Read one with `GET /v1/reviewSubmissions/{id}`.

## Add items

`POST /v1/reviewSubmissionItems` with `relationships.reviewSubmission` and exactly one item
relationship `[inferred]` from the shape of the request. Item relationships include
`appStoreVersion`, `appCustomProductPageVersion`, `appEvent`, `appStoreVersionExperimentV2`,
`inAppPurchaseVersion`, `subscriptionVersion`, `subscriptionGroupVersion`,
`appAssetLibraryImage`, `appAssetLibraryVideo`, `retentionMessageVersion`, and the Game
Center and background-asset version types; the full list is in
`reviewsubmissionitemcreaterequest`.

```json
{ "data": { "type": "reviewSubmissionItems", "relationships": {
  "reviewSubmission": { "data": { "type": "reviewSubmissions", "id": "…" } },
  "appStoreVersion":  { "data": { "type": "appStoreVersions",  "id": "…" } } } } }
```

Item `state`: `READY_FOR_REVIEW`, `ACCEPTED`, `APPROVED`, `REJECTED`, `REMOVED`.
`GET /v1/reviewSubmissions/{id}/items` lists them.

## Submit

`PATCH /v1/reviewSubmissions/{id}` with `attributes.submitted: true`. That the PATCH is the
submit action follows from the attribute name; Apple's page only says "edit the details or
contents" `[inferred]`. Treat submitting as hard to undo; cancelling is the only way back `[inferred]`.

```json
{ "data": { "type": "reviewSubmissions", "id": "…", "attributes": { "submitted": true } } }
```

## Read the state

`attributes.state`: `READY_FOR_REVIEW`, `WAITING_FOR_REVIEW`, `IN_REVIEW`,
`UNRESOLVED_ISSUES`, `CANCELING`, `COMPLETING`, `COMPLETE`; `submittedDate` once sent.
`UNRESOLVED_ISSUES` means App Review found something to fix, with the details in App Store
Connect `[inferred]`. Read the version's `appVersionState` too (`appversionstate`).

## Cancel or remove

`PATCH /v1/reviewSubmissions/{id}` with `attributes.canceled: true` cancels `[inferred]`
from the attribute name; the state passes through `CANCELING`. `DELETE
/v1/reviewSubmissionItems/{id}` removes an item (204).

## App Review information

Contact and demo-account details live on `appStoreReviewDetails`, one per version. Read it
with `GET /v1/appStoreVersions/{id}/appStoreReviewDetail`; create with
`POST /v1/appStoreReviewDetails` (relationship `appStoreVersion`); change with
`PATCH /v1/appStoreReviewDetails/{id}`. Attributes: `contactFirstName`, `contactLastName`,
`contactEmail`, `contactPhone`, `demoAccountRequired` (bool), `demoAccountName`,
`demoAccountPassword`, `notes`. Never put a real demo password in a file the agent writes
into the repository; pass it in the request body only.

The demo password never goes through the chat. Collect it with the secret-input tool when
the agent has one, delivered to a file (`request_secret` in T3 Code); otherwise ask the
user to save it to a file outside the repository. Build the body from that file inside
the command:

```sh
jq -n --rawfile pw <secret file> --arg id <detail id> \
  '{data: {type: "appStoreReviewDetails", id: $id, attributes: {demoAccountPassword: ($pw | rtrimstr("\n"))}}}' > <body file>
```

In the review table, show the password as `<from file>`, then send the real one with
`--body <body file> --apply`. The response, and
any later read of the detail, echoes the password, so pipe it through
`grep -v '"demoAccountPassword"'`. Delete the secret file and the body file once the
write is sent.
