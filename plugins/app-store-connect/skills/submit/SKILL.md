---
name: submit
description: >-
  Prepares and submits an App Store version for App Review: version, release
  notes, build, screenshots, age rating, review details and phased release.
  Use when the user wants to submit to the App Store, create a version such as
  2.4, or cancel a submission.
---

# Submit a version to App Review

Goal: one App Store version with its text, build, media, age rating and review
information complete, submitted, and its state reported. `asc` means
`node <this file's directory>/../../scripts/asc.mts`.

## Rules

- Reads: the plugin's MCP tool `list_apps` for the app id, otherwise `asc GET <path>`.
- Before any write, show the review table and wait for a yes:
  `../../references/writes.md` §Review before a write.
- With each `--apply`, pass `--summary '<what this write does, in plain words>'` and
  `--step <n>/<total>` for its place in the plan you showed. In Claude Code a hook shows
  them under the facts it reads from the request and asks the user to confirm. If they
  decline, don't send it again; ask what to change.
- Also track each write of the plan in the task list when the agent has one (TaskCreate
  in Claude Code, `update_plan` in Codex); the plan in chat stays the record.
- Ask separately, naming the consequence, before: submitting for review, a manual
  release request (Apple says it cannot be cancelled), deleting a version or an asset.
  Put the consequence in the question, with the question tool when the agent has one
  (AskUserQuestion in Claude Code); otherwise in a message of its own, and wait.
- Take endpoints, fields and enum values from the references. If one is missing, look
  it up with `fetch-doc.mts` (`../../references/docs-lookup.md` §Fetching a page).
- Ask the user for release notes, age-rating answers and the demo account. Do not
  write or guess them. How to ask for the answers and the demo password:
  `../../references/age-rating.md` §Asking for the answers and
  `../../references/review-submission.md` §App Review information.

## Steps

1. **Find the app and version.** Use the app the user named, or read
   `PRODUCT_BUNDLE_IDENTIFIER` from the repo's Xcode project. With neither, ask which app.
   `list_apps` with that bundle ID, and name the app back before the first write. Read the versions:
   `../../references/app-store-version.md` §Find or create the version. Only a version
   in `PREPARE_FOR_SUBMISSION` is safe to edit (§States). Create one if none fits, after
   the review.
2. **Set the text.** Release notes, promotional text and description per locale:
   `../../references/app-store-version.md` §Localizations. Read what exists, then
   PATCH or POST each locale.
3. **Attach the build.** Pick a `VALID` build with
   `../../references/testflight.md` §Find the build, then
   `../../references/app-store-version.md` §Attach a build.
4. **Add the media.** `../../references/app-media.md` §Read the specifications, then
   §Upload an image or video, §Place the asset and §Order placements. Do not use the
   deprecated screenshot and preview sets (`../../references/deprecations.md`
   §Deprecated). The byte transfer goes to Apple's upload URLs, not through `asc`; show
   the plan and get a yes first.
5. **Declare the age rating.** `../../references/age-rating.md` §Find the declaration
   and §Content answers; §Overrides if the user needs the Korea or age override.
6. **Add App Review information.** Contact and demo account:
   `../../references/review-submission.md` §App Review information.
7. **Choose the release.** Manual, after approval or scheduled, and phased rollout:
   `../../references/app-store-version.md` §Release type and §Phased release.
8. **Check before submitting.** Read the version with its localizations, build, review
   detail and media placements, and list every gap as a checklist. Stop while any gap is
   open.
9. **Create the submission.** `../../references/review-submission.md` §Create the
   submission, then §Add items with the version. Review each write.
10. **Submit.** Hard to undo. State the version, build, locales and release type, ask
    separately, then follow `../../references/review-submission.md` §Submit.
11. **Report the state.** `../../references/review-submission.md` §Read the state,
    plus the version's `appVersionState`. On `UNRESOLVED_ISSUES` tell the user to open
    App Store Connect for the details. Review takes hours to days: offer a check that
    outlives the session (a cloud schedule) when the agent has one; otherwise tell the
    user to ask for the state again later.
12. **Cancel or release when asked.** §Cancel or remove in the same reference; a manual
    release is `../../references/app-store-version.md` §Release type, asked separately.

## Done when

The submission exists, its state is shown, and the user has the list of anything still
open (for example, a phased release they chose not to enable).

For questions outside these steps, start from `../../references/README.md`.
