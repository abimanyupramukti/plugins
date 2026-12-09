# Age rating declarations

How to read and answer the age-rating questions for an app before submitting it, including the Korea override and the social media flags. All facts `[docs 2026-11-09]`. Read from: `age-ratings`, `get-v1-appinfos-_id_-ageratingdeclaration`, `patch-v1-ageratingdeclarations-_id_`, `ageratingdeclaration/attributes-data.dictionary`, `ageratingdeclarationupdaterequest`, `app-store-connect-api-4-4-1-release-notes`.

## Find the declaration

Apple: "You must fill out this information before submitting your app for review." The
declaration hangs off the app info, not the version: `GET /v1/apps/{id}/appInfos`, then
`GET /v1/appInfos/{id}/ageRatingDeclaration`. Apple's PATCH page names a different path
(`GET-v1-appStoreVersions-{id}-ageRatingDeclaration`) to obtain the id; the app-info path
is the one the age-rating collection page lists. Change it with
`PATCH /v1/ageRatingDeclarations/{id}`; the body is `type: ageRatingDeclarations`, the `id`
and the attributes below.

## Content answers

Frequency answers take `NONE`, `INFREQUENT`, `FREQUENT`. `INFREQUENT_OR_MILD` and
`FREQUENT_OR_INTENSE` are deprecated; use `INFREQUENT` or `FREQUENT`.

| Kind | Attributes |
|---|---|
| Frequency | `alcoholTobaccoOrDrugUseOrReferences`, `contests`, `gamblingSimulated`, `gunsOrOtherWeapons`, `horrorOrFearThemes`, `matureOrSuggestiveThemes`, `medicalOrTreatmentInformation`, `profanityOrCrudeHumor`, `sexualContentGraphicAndNudity`, `sexualContentOrNudity`, `violenceCartoonOrFantasy`, `violenceRealistic`, `violenceRealisticProlongedGraphicOrSadistic` |
| Yes or no | `advertising`, `gambling`, `healthOrWellnessTopics`, `lootBox`, `messagingAndChat`, `parentalControls`, `ageAssurance`, `unrestrictedWebAccess`, `userGeneratedContent`, `socialMedia`, `socialMediaAgeRestricted` |
| Other | `kidsAgeBand` (`kidsageband`), `gracRatingClassificationNumber` (string), `developerAgeRatingInfoUrl` (URI) |

`socialMedia` says the app includes social media features and `socialMediaAgeRestricted`
that those features are age restricted; both arrived in API 4.4.1.

## Asking for the answers

Every answer is the user's legal declaration, so ask for each one and mark none as
recommended. Frequency and yes-or-no attributes fit the question tool when the agent has
one (AskUserQuestion in Claude Code), one question per attribute and at most four per
call. `kidsAgeBand`, the GRAC number and the URL are free text. Without a question tool,
list every attribute in one message, numbered, and wait.

## Overrides

- `ageRatingOverrideV2`: `NONE`, `NINE_PLUS`, `THIRTEEN_PLUS`, `SIXTEEN_PLUS`, `EIGHTEEN_PLUS`,
  `UNRATED`. `ageRatingOverride` is deprecated (it has `SEVENTEEN_PLUS` instead of
  `EIGHTEEN_PLUS`).
- `koreaAgeRatingOverride`: `NONE`, `ALL`, `TWELVE_PLUS`, `FIFTEEN_PLUS`, `NINETEEN_PLUS`.
  Apple: set it to the rating that the `gracRatingClassificationNumber` represents.

## Read the result

`GET /v1/appInfos/{id}/territoryAgeRatings` lists the rating per territory that Apple
calculates from the answers (`TerritoryAgeRating`).

Do not guess the answers. They are the developer's legal declaration about the app: ask
the user for each one and show the review table for the PATCH before sending it (`writes.md`).
