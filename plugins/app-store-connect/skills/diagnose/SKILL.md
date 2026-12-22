---
name: diagnose
description: >-
  Finds the failing action of an Xcode Cloud build, its errors or failing
  tests, and the likely cause, without changing anything. Use when a build or
  workflow failed and the user wants to know why, which tests failed, or what
  the build log says. To change the workflow, use app-store-connect:configure-ci;
  to rebuild, app-store-connect:build.
---

# Explain why an Xcode Cloud build failed

Goal: name the failing action, the errors or failing tests behind it, and the most
likely cause, with file and line where the API has them. This skill only reads. `asc`
means `node <this file's directory>/../../scripts/asc.mts`.

## Rules

- Reads: the plugin's MCP tools (`list_ci_products`, `list_workflows`, `list_build_runs`,
  `get_build_run`), otherwise `asc GET <path>`.
- Do not change a workflow or start a build here. Offer `app-store-connect:configure-ci`
  or `app-store-connect:build` when the fix needs one.
- Say what the API cannot show instead of reporting "no errors found".
- Take endpoints, fields and enum values from the references; look up a missing one with
  `fetch-doc.mts` (`../../references/docs-lookup.md` §Fetching a page).

## Steps

1. **Find the run.** Resolve the app to its product with `list_ci_products`, the
   workflow with `list_workflows`, then the newest failed run with `list_build_runs`.
   Follow `../../references/build-run.md` §Recipe: why did the latest build fail?
   Treat `FAILED` and `ERRORED` as failures; a `SKIPPED` run was superseded, not broken.
2. **Read the run.** `get_build_run` returns the actions, with issues and test failures for
   those that did not succeed. The fields and their values are in
   `../../references/build-run.md` §CiBuildRun attributes, §CiBuildAction, §CiIssue and
   §CiTestResult.
3. **Pick the failing action.** One that is required to pass and did not succeed. A
   post-action such as TestFlight distribution appears as an extra `TEST` action; do not
   mistake it for a test run (`../../references/build-run.md` §CiBuildAction).
4. **Explain the errors.** Report each error as `path:line message`, stripping the
   build machine prefix (§CiIssue). For tests report `Class.test` with its message and
   the destinations that failed (§CiTestResult). `ERRORED` means Xcode Cloud itself
   failed, not the code.
5. **When there are no issues,** the cause is in the logs. Offer the `LOG_BUNDLE`
   artifact (`../../references/build-run.md` §CiArtifact): the download URL expires, the
   bundle is a zip, and downloading it writes to disk, so ask where (`~/Downloads` /
   `A folder you name`), and wait. A failing `ci_scripts` step leaves no issue entry; check
   `../../references/environment-and-scripts.md` §5 ci_scripts conventions.
6. **Run with no actions at all.** It ended seconds after creation and the API has no
   detail (`../../references/build-run.md` §Recipe, last step). Say that and point the
   user to the build page in App Store Connect or Xcode.
7. **Suspect the setup.** A toolchain mismatch: `../../references/toolchain.md`
   §Xcode and macOS versions. A missing variable or secret:
   `../../references/environment-and-scripts.md` §1 The API gap, since the API cannot
   list variable names; ask the user to check the workflow's Environment section.
8. **Report.** Build number, branch or pull request, start reason, each failed action
   with its errors, the likely cause, and what you could not see.

## Done when

The user has the failing action, its concrete errors or tests, a likely cause, and the
next step, or an honest note that the cause is only in App Store Connect or the log.

For questions outside these steps, start from `../../references/README.md`.
