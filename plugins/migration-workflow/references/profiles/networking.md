# Profile: networking services (unproven draft)

Moving endpoints from a legacy client (completion handlers, a third-party wrapper, hand-rolled mappers) to a new service layer (async/await, typed or generated client). This draft hasn't been run end to end, so check each line against the codebase while charting and record what differs under the plan file's `Project deviations from the profile`.

- **Source of truth:** the API contract (an OpenAPI spec, or the backend's documented contract). It owns paths, parameters and response shapes; the code owns type and method names.
- **Legacy surface:** each endpoint's call sites, request builders, response mappers, error mapping, retry and auth handling. Count them by endpoint group and feature.
- **Tier A proof:** for each migrated endpoint, the request the new layer builds (method, path, query, headers, body) equals the legacy one, and the same recorded response decodes to an equal model.
  - Prove this with recorded request/response fixtures and contract tests.
  - Error paths are covered too: decoding failures, 4xx/5xx, timeouts, cancellation.
- **Tier B evidence:** a request/response diff per intended change (a renamed parameter, a stricter decode, a new header), plus the user-visible behaviour change written as a test scenario.
- **Map shape:** (legacy call, endpoint, new service method, tier).
- **Near rule:** identical wire format means Tier A. Any wire-format or error-behaviour difference means Tier B. A contract mismatch goes to the owner list for the backend team.
- **Delete criterion:** the legacy client has no callers for the item's endpoints, and its mappers and wrapper types are removed.
- **Likely traps:**
  - threading differences (main-actor delivery)
  - cancellation semantics
  - silent retries
  - auth refresh races
  - date and number decoding strategies
  - analytics events fired from the legacy layer
