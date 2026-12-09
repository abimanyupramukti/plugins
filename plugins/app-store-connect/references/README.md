# References index

One file per noun. Read the section a skill names, not the whole file. Page names in
backticks are `scripts/fetch-doc.mts` slugs.

- `auth.md` — How to get a key and sign a token.
  - Keys: team vs individual — Which key type, and where it is created?
  - Token claims — What goes in the JWT header and payload?
  - Lifetime and scope — How long can a token live, and when is it scoped?
  - Signing code — Working Node, browser, Python code?
  - Where to keep the key — Where does the .p8 live?
  - Credentials this plugin reads — How do the MCP server and `scripts/asc.mts` find the key?
  - Diagnosing a 401 — Why is the token rejected?
- `requests.md` — How requests and responses are shaped.
  - JSON:API shape, Paging, No CORS, Rate limits, Errors — include, fields, `links.next`, 429, browser calls, error bodies.
- `docs-lookup.md` — How to check Apple's docs instead of guessing.
  - Fact tags, Fetching a page, Page path patterns, Reading the output, Release notes.
- `deprecations.md` — What Apple deprecated and what is new since 4.4.1.
- `workflow.md` — Xcode Cloud workflows.
  - 1 Endpoints, 2 Attributes, 3 Start conditions, 4 Actions, 5 Toolchain pairing — What can a workflow hold?
  - 6 Creating, 7 Updating without losing data, 8 Example body — How to write one safely?
  - 9 Not in the API — Which settings can never be set here?
- `build-run.md` — Xcode Cloud build runs.
  - Endpoints, attributes, actions, issues, test results, artifacts — What does a run expose?
  - Recipe: why did the latest build fail? Starting a build, Following a run — How to diagnose, start or wait for one?
- `build-source.md` — Repositories, branches, tags, pull requests a build can start from.
- `toolchain.md` — Products, Xcode and macOS versions, app icons.
  - The object model, Apps and products, Xcode and macOS versions, App icons.
- `environment-and-scripts.md` — The env var and secret gap, `ci_scripts`, `CI_*` variables.
  - 1 The API gap, 2 Two kinds of variables, 3 Secrets, 4 Syncing many apps, 5 ci_scripts, 6 CI_* variables.
- `app-store-version.md` — App Store versions.
  - Find or create, States, Localizations (release notes, promotional text), Attach a build, Release type, Phased release.
- `review-submission.md` — Sending a version to App Review.
  - Create, Add items, Submit, Read the state, Cancel or remove, App Review information (contact, demo account).
- `app-media.md` — Screenshots and previews via the App Asset Library.
  - Model, Read the specifications, Upload, Place the asset, Order placements, Deprecated sets.
- `age-rating.md` — Age rating declaration: find it, content answers, asking for the answers, overrides (Korea), result.
- `testflight.md` — TestFlight.
  - Find the build, Groups, Testers, Give a build to a group, What to test, External beta review.
- `signing.md` — Certificates, profiles, bundle IDs and capabilities, devices.
  - Access limits, Certificates, Bundle IDs and capabilities, Devices, Profiles.
