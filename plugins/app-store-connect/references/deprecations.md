# Deprecated resources and what is new since 4.4.1

Which App Store Connect API resources Apple has deprecated, what replaces them, and what is new. Source: release notes `app-store-connect-api-4-4-1-release-notes` through `app-store-connect-api-4-6-release-notes` `[docs 2026-11-09]`.

## Deprecated

A deprecated resource still answers, so code built on it works until Apple turns it
off. Before you write new code against a resource, check the release notes for it. As
of API 4.6 `[docs 2026-11-09]`:

| Deprecated | Use instead | Since |
|---|---|---|
| App Screenshot Sets, App Screenshots, App Preview Sets, App Previews, App Event Screenshots, App Event Video Clips | App Asset Library images and videos, placed on a localization with App Asset Library placements (see Apple's "Migrating to the App Asset Library") | 4.5.1 |
| In-App Purchase, subscription and subscription group localizations (v1), In-App Purchase and subscription images (v1) | The v2 endpoints, scoped to an In-App Purchase, subscription or subscription group **version** | 4.4.1 |
| In-App Purchase Submissions, Subscription and Subscription Group Submissions | Review submissions, with an `inAppPurchaseVersion`, `subscriptionVersion` or `subscriptionGroupVersion` item | 4.4.1 |
| The `territories` relationship on app tags | Nothing; `include=territories` on List App Tags is no longer accepted | 4.5 |
| The `INSTALLS` Download sales and trends report | Nothing; no new reports after November 4, 2026, but older ones still download | 4.6 |

## New since 4.4.1

In-App Purchase and subscription metadata live in versions (4.4.1); an app performance
overview, multi-seat subscriptions and Game Center score moderation (4.5); the
`IPHONE_DUO` display class for media (4.5.1); retention messages and offers for
subscriptions (4.6). Look up their endpoints with `fetch-doc` before you use them.
`socialMedia` and `socialMediaAgeRestricted` on the age rating declaration arrived in
4.4.1 (`ageratingdeclaration`).
