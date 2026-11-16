# Xcode Cloud environment variables, secrets, and ci_scripts

What the API cannot do for variables and secrets, how to keep many apps in sync anyway, and the `ci_scripts` and `CI_*` conventions.

Sources: `xcode/writing-custom-build-scripts`, `xcode/environment-variable-reference`,
`xcode/sharing-environment-variables-across-xcode-cloud-workflows`,
`xcode/xcode-cloud-workflow-reference` `[docs 2026-10-09]`.

## Contents

1. The API gap
2. Two kinds of custom variables
3. Secrets
4. Keeping many apps in sync without an API
5. ci_scripts conventions
6. Predefined CI_* variables

## 1. The API gap

The App Store Connect API has no field or endpoint for workflow environment
variables, shared environment variables, or their secret flag. Apple's OpenAPI spec
(v4.5.1) has no path or schema property matching variable, secret, or environment
for Xcode Cloud, and the 4.6 release notes add nothing for Xcode Cloud
`[docs 2026-11-16]`. Consequences:

- You cannot read which variables a workflow uses, not even their names.
- A workflow created with `POST /v1/ciWorkflows` starts with none.
- A PATCH neither removes nor changes them.
- Anything that templates workflows across apps must produce a **manual checklist**
  for variables: name, which workflows, secret or not — never the secret value in a file.

If a user asks to "set the env var via the API", say plainly that it is not possible,
then offer the checklist or the bootstrap pattern below.

## 2. Two kinds of custom variables

| | Workflow variable | Shared variable |
|---|---|---|
| Defined in | One workflow's Environment section | App Store Connect → app → Xcode Cloud → Settings → Shared Environment Variables; or Xcode → Report navigator → Cloud → Control-click project → Manage Environment Variables |
| Scope | That workflow | The product (app/project); then attached to selected workflows |
| Options | Secret ("Keep value redacted") | Secret; "Only the Account Holder" may edit |

A shared variable has **one value** for every workflow it is attached to. If a value
must differ by scheme or workflow (a per-environment config file, a different API
host), either use workflow variables, or ship both values and choose in the script
with `CI_WORKFLOW` / `CI_XCODE_SCHEME`. Attaching one shared value to workflows that
need different values is a silent bug.

## 3. Secrets

- Marking a variable secret replaces its value with `**********` in build logs.
  Printing it is still a bad idea; derived values (base64 of the secret, a file
  containing it) are not masked `[inferred]`.
- Test actions see custom variables too, renamed with a `TEST_RUNNER_` prefix that
  `xcodebuild` strips for the test process.
- Scripts cannot `sudo`.
- Keep the source of truth for every secret in a password manager or secret store;
  Xcode Cloud is a destination, not the record.

## 4. Keeping many apps in sync without an API

Pattern: **one bootstrap secret, everything else fetched.**

1. Store one shared secret variable per app — a read-only token for your secret store
   (a password-manager service account, a cloud secret manager, a private
   repository deploy key).
2. In `ci_scripts/ci_post_clone.sh`, use it to fetch the real secrets and write them
   where the build expects them (an `.xcconfig`, a plist, environment for later
   scripts). Choose values per `CI_WORKFLOW` or `CI_XCODE_SCHEME`.
3. Rotating or adding a secret is then a change in the store, not in N apps' Xcode
   Cloud settings. Only the bootstrap token needs the manual checklist.

Apple says files a custom build script creates are not available to the other
scripts and are deleted afterwards `[docs 2026-10-09]`, yet its own examples edit a
plist in `ci_post_clone.sh` for the build to use. So fetch a value inside the script
that needs it; to hand it to the build, write it into the cloned source (a config
file the project already reads) and confirm with one build that `xcodebuild` sees it
`[inferred]`.

## 5. ci_scripts conventions

- Directory `ci_scripts/` next to the `.xcodeproj` / `.xcworkspace`; scripts run with
  it as the working directory. Only one per repository is recognized.
- Exactly three entry points, at the top level of that directory:

| File | Runs |
|---|---|
| `ci_post_clone.sh` | After the clone. Install tools, fetch secrets, edit plists |
| `ci_pre_xcodebuild.sh` | Before `xcodebuild` |
| `ci_post_xcodebuild.sh` | After `xcodebuild`, **even if it failed** — check `CI_XCODEBUILD_EXIT_CODE` |

- They run for **every action** of every workflow. Branch on `CI_XCODEBUILD_ACTION`,
  `CI_WORKFLOW`, `CI_PRODUCT_PLATFORM` to do work only where it belongs.
- Make them executable (`chmod +x`) and start with a shebang; otherwise Xcode Cloud
  runs `zsh <file>`. The default shell is zsh.
- Exit non-zero to fail the build; use `set -e`.
- Helper scripts go in the same directory (subdirectories allowed); don't prefix them
  `ci_`. Resources the scripts need belong in `ci_scripts/` or are symlinked into it.
- Never `echo` a secret, even a masked one.

```sh
#!/bin/sh
set -e
if [ "$CI_XCODEBUILD_ACTION" = "archive" ] && [ "$CI_WORKFLOW" = "Release" ]; then
  ./upload_symbols.sh "$CI_ARCHIVE_PATH"
fi
```

## 6. Predefined CI_* variables

Always available: `CI`, `CI_XCODE_CLOUD` (both `TRUE`), `CI_BUILD_ID`, `CI_BUILD_NUMBER`,
`CI_BUILD_URL`, `CI_BUNDLE_ID`, `CI_COMMIT`, `CI_DERIVED_DATA_PATH`,
`CI_PRIMARY_REPOSITORY_PATH`, `CI_PRODUCT`, `CI_PRODUCT_ID`, `CI_PRODUCT_PLATFORM`,
`CI_PROJECT_FILE_PATH`, `CI_START_CONDITION` (`manual`, `manual_rebuild`, `push`,
`pr_open`, `pr_update`, `schedule`), `CI_TEAM_ID`, `CI_WORKFLOW`, `CI_WORKFLOW_ID`,
`CI_WORKSPACE_PATH`, `CI_XCODE_PROJECT`, `CI_XCODE_SCHEME`, `CI_XCODEBUILD_ACTION`
(`analyze`, `archive`, `build`, `build-for-testing`, `test-without-building`),
`CI_XCODEBUILD_EXIT_CODE` (after `xcodebuild`), plus `HTTP_PROXY` / `HTTPS_PROXY`.

By start condition: `CI_BRANCH` (branch builds), `CI_TAG` (tag builds), `CI_GIT_REF`
(both), and for pull requests `CI_PULL_REQUEST_NUMBER`, `CI_PULL_REQUEST_HTML_URL`,
`CI_PULL_REQUEST_SOURCE_BRANCH`, `CI_PULL_REQUEST_SOURCE_COMMIT`,
`CI_PULL_REQUEST_SOURCE_REPO`, `CI_PULL_REQUEST_TARGET_BRANCH`,
`CI_PULL_REQUEST_TARGET_COMMIT`, `CI_PULL_REQUEST_TARGET_REPO`.

Test actions: `CI_RESULT_BUNDLE_PATH`, `CI_TEST_DESTINATION_DEVICE_TYPE`,
`CI_TEST_DESTINATION_RUNTIME`, `CI_TEST_DESTINATION_UDID`, `CI_TEST_PLAN`,
`CI_TEST_PRODUCTS_PATH`.

Archive actions: `CI_ARCHIVE_PATH`, `CI_AD_HOC_SIGNED_APP_PATH`,
`CI_APP_STORE_SIGNED_APP_PATH`, `CI_DEVELOPMENT_SIGNED_APP_PATH`,
`CI_DEVELOPER_ID_SIGNED_APP_PATH`.

Run `fetch-doc.mts xcode/environment-variable-reference` for the full descriptions
and any variables added since this date.
