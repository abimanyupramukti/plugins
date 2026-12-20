# Requests to the App Store Connect API

How to shape, page and read requests and errors: includes, paging, rate limits, CORS.

## JSON:API shape

Resources come as `data[].{id,type,attributes,relationships}`. Related objects arrive
only when you ask with `include=`, and then in a separate top-level `included[]` you
join by `type` + `id`. Use `fields[<type>]=a,b` to trim attributes. curl treats `[`
`]` as a glob, so pass `-g` or encode them (`fields%5Bapps%5D=name`).

## Paging

`limit` is capped at 200 on most lists `[docs 2026-10-09]`. Follow `links.next` until it
is absent. It is an absolute `https://api.appstoreconnect.apple.com/...?cursor=…` URL
`[live 2026-10-09]` — if you go through a proxy, rewrite it to the proxy's base or the
next page bypasses it. `meta.paging.total` is present on some lists (`/v1/apps`) and
absent on others (build runs) `[live 2026-10-09]`, so don't rely on it. Guard against a
repeated `next` and cap the page count.

## No CORS

The API sends no `Access-Control-Allow-Origin`, so a browser page cannot call it
directly. Route through a dev-server proxy or a small backend. Never ship the `.p8` to a
browser you do not control.

## Rate limits

Every response has `X-Rate-Limit: user-hour-lim:N;user-hour-rem:M;`, per API key, over
a rolling hour. Exceeding it returns HTTP 429 `RATE_LIMIT_EXCEEDED`; back off, never retry
in a loop `[docs 2026-11-09]`.

## Errors

Error bodies are `{"errors":[{"status","code","title","detail"}]}`. Show `detail`; it
usually names the bad parameter. 401 means the token is wrong, 403 usually the key's
role `[inferred]`.
