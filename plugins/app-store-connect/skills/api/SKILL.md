---
name: api
description: >-
  Use when calling the App Store Connect API (api.appstoreconnect.apple.com) from
  code, a script, curl, or an agent — signing the ES256 JWT from a .p8 API key,
  issuer ID and key ID, a 401 NOT_AUTHORIZED, a CORS error calling ASC from a
  browser, paging with links.next, include/fields/limit query parameters, 429
  rate limits — or when you need to check what an ASC endpoint, object, or enum
  really contains before relying on it, or whether Apple has deprecated it
  (screenshot and preview sets, v1 In-App Purchase and subscription
  localizations and submissions, the INSTALLS sales report), or set up the
  plugin's App Store Connect MCP tools. For Xcode Cloud workflows, build runs, and CI environment variables,
  also load app-store-connect:xcode-cloud.
---

# App Store Connect API

**Check a field in Apple's docs before you write code against it.** The API is
large, Apple changes it, and plausible-sounding endpoints often do not exist
(there is no `GET /v1/ciWorkflows`, for example). One `fetch-doc` call settles it.

## How sure is each fact here

Facts carry one of three tags. Treat them differently.

| Tag | Meaning | What to do |
|---|---|---|
| `[docs 2026-10-09]` | Read from Apple's docs on that date | Safe to rely on; re-check with `fetch-doc` if the date is old or a call fails |
| `[inferred]` | Follows from the schema or JSON:API rules, not stated by Apple | Say so when you rely on it; verify against a real response |
| `[live]` | Observed in a real API response | Strongest; still dated |

## Look it up: `scripts/fetch-doc.mts`

Apple's documentation pages are rendered by JavaScript, so a plain HTTP fetch of
`developer.apple.com/documentation/...` returns an empty shell. The same content
is published as JSON; this script prints it as text (Node 22.18+, no install):

```bash
node <this skill's directory>/scripts/fetch-doc.mts <page>
```

| You want | Page |
|---|---|
| An object's fields | `ciworkflow/attributes-data.dictionary`, `ciaction`, `cibuildrun` |
| An endpoint's query parameters, `include` values, limits | `get-v1-ciproducts-_id_-workflows` (method, then path with `{id}` → `_id_`, slashes → `-`) |
| An enum's values | `ciactiontype`, `cicompletionstatus` |
| An Xcode Cloud article | `xcode/environment-variable-reference`, `xcode/writing-custom-build-scripts` |
| What a version added or deprecated | `app-store-connect-api-release-notes`, then `app-store-connect-api-4-6-release-notes` |
| Find a page's children | Any page; follow the `->` slugs it prints under related sections |

Every type in the output is followed by `-> <slug>` for its own page, so you can
walk from an endpoint to its response to its attributes. A 404 means the slug is
wrong, not that the thing does not exist — open the parent page and follow its
links. The docs JSON rarely marks request fields as required or nullable; for that,
Apple's OpenAPI spec (a zip linked from the `appstoreconnectapi` index page) is the
authority. More detail: [references/docs-lookup.md](references/docs-lookup.md).

## Authenticating

Every request carries `Authorization: Bearer <JWT>`. Signing details, team vs
individual keys, scoped and long-lived tokens, and working code for Node, the
browser, and Python are in [references/auth.md](references/auth.md). The facts that
cause most failures `[docs 2026-11-09]`:

- Header `{"alg":"ES256","kid":"<KEY_ID>","typ":"JWT"}`; payload `iss` (issuer ID),
  `iat`, `exp`, `aud: "appstoreconnect-v1"`. Individual keys use `sub: "user"` instead of `iss`.
- `exp - iat` above 20 minutes is rejected, except scoped GET-only tokens for
  Xcode Cloud and a few other resources, which may live up to six months.
- The signature is raw 64-byte `r‖s`, not DER. Node's `crypto.sign` returns DER
  unless you pass `dsaEncoding: 'ieee-p1363'`, and a DER signature gets a 401 even
  with the right key. WebCrypto already returns the raw form.
- Reuse a token until shortly before it expires; do not sign one per request.

## Making requests

- **JSON:API shape.** Resources come as `data[].{id,type,attributes,relationships}`.
  Related objects arrive only when you ask with `include=`, and then in a separate
  top-level `included[]` you join by `type` + `id`. Use `fields[<type>]=a,b` to trim
  attributes. curl treats `[` `]` as a glob, so pass `-g` or encode them
  (`fields%5Bapps%5D=name`).
- **Paging.** `limit` maxes out at 200 on most lists `[docs 2026-10-09]`. Follow
  `links.next` until it is absent. It is an absolute
  `https://api.appstoreconnect.apple.com/...?cursor=…` URL `[live 2026-10-09]` — if you
  go through a proxy, rewrite it to the proxy's base or the next page bypasses it.
  `meta.paging.total` is present on some lists (`/v1/apps`) and absent on others
  (build runs) `[live 2026-10-09]`, so don't rely on it. Guard against a repeated
  `next` and cap the page count.
- **No CORS.** The API sends no `Access-Control-Allow-Origin`, so a browser page
  cannot call it directly. Route through a dev-server proxy or a small backend.
  Never ship the `.p8` to a browser you do not control.
- **Rate limits.** Every response has `X-Rate-Limit: user-hour-lim:N;user-hour-rem:M;`,
  per API key, over a rolling hour. Over the limit is HTTP 429 `RATE_LIMIT_EXCEEDED`;
  back off, do not retry in a loop `[docs 2026-11-09]`.
- **Errors.** Error bodies are `{"errors":[{"status","code","title","detail"}]}`. Show
  `detail`; it usually names the bad parameter.

## Deprecated resources

A deprecated resource still answers, so code built on it works until Apple turns
it off. Before you write new code against a resource, check the release notes for
it. As of API 4.6 `[docs 2026-11-09]`:

| Deprecated | Use instead | Since |
|---|---|---|
| App Screenshot Sets, App Screenshots, App Preview Sets, App Previews, App Event Screenshots, App Event Video Clips | App Asset Library images and videos, placed on a localization with App Asset Library placements (see Apple's "Migrating to the App Asset Library") | 4.5.1 |
| In-App Purchase, subscription and subscription group localizations (v1), In-App Purchase and subscription images (v1) | The v2 endpoints, scoped to an In-App Purchase, subscription or subscription group **version** | 4.4.1 |
| In-App Purchase Submissions, Subscription and Subscription Group Submissions | Review submissions, with an `inAppPurchaseVersion`, `subscriptionVersion` or `subscriptionGroupVersion` item | 4.4.1 |
| The `territories` relationship on app tags | Nothing; `include=territories` on List App Tags is no longer accepted | 4.5 |
| The `INSTALLS` Download sales and trends report | Nothing; no new reports after November 4, 2026, but older ones still download | 4.6 |

New since 4.4.1: In-App Purchase and subscription metadata live in versions (4.4.1);
an app performance overview, multi-seat subscriptions and Game Center score
moderation (4.5); the `IPHONE_DUO` display class for media (4.5.1); retention
messages and offers for subscriptions (4.6). Look up their endpoints with
`fetch-doc` before you use them.

## MCP tools in this plugin

This plugin ships a read-only MCP server (`app-store-connect`) with tools for apps,
Xcode Cloud products, workflows, Xcode/macOS versions, repositories, git
references, and build runs with their issues and test failures. Prefer those tools
over hand-written requests when they cover the question.

If a tool answers "credentials not configured", walk the user through the setup
helper. It asks for the issuer ID and key ID, copies the `.p8` to
`~/.appstoreconnect/private_keys/AuthKey_<KEY_ID>.p8` (the location Apple's
`altool` also searches), writes `~/.appstoreconnect/config.json`, and makes one test
request:

```bash
node <plugin root>/mcp/setup.mts
```

`<plugin root>` is two directories above this skill's directory. It is interactive,
so ask the user to run it themselves (in Claude Code: `! node <path>/mcp/setup.mts`).
Then restart the session so the server picks up the new config. The environment
variables `ASC_ISSUER_ID`, `ASC_KEY_ID`, and `ASC_PRIVATE_KEY_PATH` override the
config file. Never ask the user to paste the private key into the chat.
