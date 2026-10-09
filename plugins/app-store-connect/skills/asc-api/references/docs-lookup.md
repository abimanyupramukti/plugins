# Looking things up in Apple's docs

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

`scripts/fetch-doc.mts` fetches and prints one page. Run it with the bare page path
(App Store Connect API is assumed), with `xcode/<path>`, or with any
developer.apple.com documentation URL.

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

When a guessed path 404s, start from a topic index and follow the `->` slugs.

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

`app-store-connect-api-release-notes` lists what each API version added. Check it
when a field seems missing: it may be newer than the code or the tool you are
reading, or deprecated.
