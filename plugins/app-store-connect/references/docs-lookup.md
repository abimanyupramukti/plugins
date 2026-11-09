# Looking things up in Apple's docs

How to check an endpoint, object, enum or release in Apple's own docs before relying on it.

**Check a field in Apple's docs before you write code against it.** The API is large,
Apple changes it, and plausible-sounding endpoints often do not exist (there is no
`GET /v1/ciWorkflows`, for example). One `fetch-doc` call settles it.

## How sure is each fact in these references

| Tag | Meaning | What to do |
|---|---|---|
| `[docs <date>]` | Read from Apple's docs on that date | Safe to rely on; re-check with `fetch-doc` if the date is old or a call fails |
| `[inferred]` | Follows from the schema or JSON:API rules, not stated by Apple | Say so when you rely on it; verify against a real response |
| `[live <date>]` | Observed in a real API response | Strongest; still dated |
| `[spec <date>]` | Read from Apple's OpenAPI spec | Authority for required and nullable fields |

## Fetching a page

Apple's documentation pages are rendered by JavaScript, so a plain HTTP fetch of
`developer.apple.com/documentation/...` returns an empty shell. This plugin prints the
JSON twin as text (Node 22.18+, no install):

```bash
node <plugin root>/scripts/fetch-doc.mts <page>
```

## Where the machine-readable docs live

Every page under `https://developer.apple.com/documentation/<framework>/<path>` has a
JSON twin at:

```
https://developer.apple.com/tutorials/data/documentation/<framework>/<path>.json
```

`<path>` is the lowercase page path. Frameworks you need here:

| Framework | Covers |
|---|---|
| `appstoreconnectapi` | Every endpoint, object, and enum of the REST API |
| `xcode` | Xcode Cloud articles: workflow reference, custom build scripts, environment variables |

`fetch-doc.mts` takes the bare page path (App Store Connect API is assumed),
`xcode/<path>`, or any developer.apple.com documentation URL. Every type in the output
is followed by `-> <slug>` for its own page, so you can walk from an endpoint to its
response to its attributes.

## Page path patterns

| Kind | Pattern | Example |
|---|---|---|
| Object | lowercase type name | `ciworkflow`, `cibuildrun`, `ciaction` |
| Object's attributes / relationships | `<object>/attributes-data.dictionary`, `<object>/relationships-data.dictionary` | `ciworkflow/attributes-data.dictionary` |
| Nested object | `<object>/<field>-data.dictionary` | `ciaction/testconfiguration-data.dictionary` |
| Endpoint | `<method>-<path with / → - and {id} → _id_>` | `get-v1-ciproducts-_id_-workflows`, `patch-v1-ciworkflows-_id_` |
| Request body | `<object>createrequest`, `<object>updaterequest` | `ciworkflowupdaterequest` |
| Enum | lowercase type name | `ciactiontype`, `cicompletionstatus` |
| Topic index | lowercase title | `xcode-cloud-workflows-and-builds` |
| Xcode Cloud article | `xcode/<article>` | `xcode/environment-variable-reference`, `xcode/writing-custom-build-scripts` |
| Release notes | `app-store-connect-api-<major>-<minor>-release-notes` | `app-store-connect-api-4-6-release-notes` |

A 404 means the slug is wrong, not that the thing does not exist. Open the parent page
or a topic index and follow the `->` slugs.

## Reading the output

- **Endpoints** print the URL, path and query parameters with their allowed values
  (`include`, `fields[...]`, `sort`), `limit` maximums, and the response type with a
  `->` to its page.
- **Objects** print each property with its type, description, and allowed values.
- `(required)` appears only where Apple marks it. Most response attributes are
  optional in the schema, so "not required" says nothing about whether a real
  response includes the field.

## What the docs JSON does not tell you

- Whether a request field is nullable, and which body fields are required on create
  vs update. Use Apple's OpenAPI spec for that: the `appstoreconnectapi` index page
  links a zip (`app-store-connect-openapi-specification.zip`) with one JSON file. Search
  its `components.schemas` for `<Object>CreateRequest` / `<Object>UpdateRequest`.
- Runtime behaviour: whether PATCH replaces nested objects or merges them, how long
  a download URL lives, which fields a real response omits. Only a live request
  shows that — tag such conclusions `[inferred]` until you have seen one.

## Release notes

`app-store-connect-api-release-notes` lists what each API version added or deprecated.
Check it when a field seems missing: it may be newer than the code or the tool you are
reading, or deprecated. Latest is 4.6 `[docs 2026-11-09]`.
