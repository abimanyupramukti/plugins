---
name: build
description: >-
  Use when the user wants a QA or test build made and delivered: "run the Release
  workflow", "build the feature branch", "build this PR", "get a build to testers",
  "start an Xcode Cloud build", "send it to TestFlight".
---

# Make a build and get it to testers

Goal: an Xcode Cloud build run started from the right source, followed to the end, and
the resulting build in the right TestFlight groups with test notes. `asc` means
`node <this file's directory>/../../scripts/asc.mts`.

## Rules

- Reads: the plugin's MCP tools (`list_ci_products`, `list_workflows`, `get_workflow`,
  `list_repositories`, `list_git_references`, `list_build_runs`, `get_build_run`),
  otherwise `asc GET <path>`.
- Every write goes through `asc`: run it without `--apply`, show the user the dry run,
  and add `--apply` only after a yes.
- Ask separately before starting a build (it uses compute hours and cannot be
  undone) and before giving a build to an external group (testers may be notified).
- Take endpoints, fields and enum values from the references. If one is missing, look
  it up with `fetch-doc.mts` (`../../references/docs-lookup.md` §Fetching a page).
- Name the app, workflow and source back to the user before the first write, so a
  wrong guess is caught before it costs compute hours.

## Steps

1. **Find the product and workflow.** `list_ci_products`, then `list_workflows` for the
   app. No product means Xcode Cloud is not set up for the app
   (`../../references/toolchain.md` §Apps and products); tell the user and stop.
2. **Pick or change the workflow.** Reuse one that already builds what the user wants.
   `../../references/workflow.md` §3 Start conditions and §4 Actions say what each can
   do. If the workflow must change, hand over to `app-store-connect:configure-ci`.
3. **Choose the source.** Branch or tag: `../../references/build-source.md` §Branches
   and tags with `list_git_references`. Pull request: §Pull requests. A build can only
   start from the workflow's own repository (§Repositories).
4. **Start the run.** `../../references/build-run.md` §Starting a build. Dry run, ask,
   then `--apply`; keep the new build run's id.
5. **Follow it.** `get_build_run` for `executionProgress` and `completionStatus`
   (`../../references/build-run.md` §CiBuildRun attributes). Poll no faster than once
   a minute (`../../references/requests.md` §Rate limits). If it fails, hand over to
   `app-store-connect:diagnose`.
6. **Find the TestFlight build.** The workflow's TestFlight post-action is not visible
   in the API (`../../references/workflow.md` §9 Not in the API). Find the build with
   `../../references/testflight.md` §Find the build and wait for `VALID`.
7. **Add test notes.** What to test, per locale, from the user's words:
   `../../references/testflight.md` §What to test.
8. **Give the build to groups.** Choose from §Groups, then §Give a build to a group.
   For an external group, say that external testers need beta app review and follow
   `../../references/testflight.md` §External beta review, asked separately; testers
   and groups themselves belong to `app-store-connect:manage-testers`.

## Done when

The user has the build run's number and result, the TestFlight build's state, and the
groups it was given to, or a clear statement of which step is still waiting.

For questions outside these steps, start from `../../references/README.md`.
