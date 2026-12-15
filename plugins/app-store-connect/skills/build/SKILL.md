---
name: build
description: >-
  Starts an Xcode Cloud build from the right branch, tag or PR, follows it to
  the end and reports the TestFlight build's state. Use when the user wants a
  build for QA or testers: "run the Release workflow", "build this PR", "send
  it to TestFlight". To give an existing build to a group, use
  app-store-connect:manage-testers.
---

# Make a build for testers

Goal: an Xcode Cloud build run started from the right source, followed to the end, and
the resulting TestFlight build `VALID` and handed over for delivery. `asc` means
`node <this file's directory>/../../scripts/asc.mts`.

## Rules

- Reads: the plugin's MCP tools (`list_ci_products`, `list_workflows`, `get_workflow`,
  `list_repositories`, `list_git_references`, `list_build_runs`, `get_build_run`),
  otherwise `asc GET <path>`.
- Before any write, show the review table and wait for a yes:
  `../../references/writes.md` §Review before a write.
- With each `--apply`, pass `--summary '<what this write does, in plain words>'` and
  `--step <n>/<total>` for its place in the plan you showed. In Claude Code a hook shows
  them under the facts it reads from the request and asks the user to confirm. If they
  decline, don't send it again; ask what to change.
- Ask separately before starting a build (it uses compute hours and cannot be
  undone) and before giving a build to an external group (testers may be notified).
  Put the consequence in the question, with the question tool when the agent has one
  (AskUserQuestion in Claude Code); otherwise in a message of its own, and wait.
- Take endpoints, fields and enum values from the references. If one is missing, look
  it up with `fetch-doc.mts` (`../../references/docs-lookup.md` §Fetching a page).
- Name the app, workflow and source back to the user before the first write, so a
  wrong guess is caught before it costs compute hours.

## Steps

1. **Find the product and workflow.** For a PR, step 2 finds the app. Otherwise use the
   app the user named, or read `PRODUCT_BUNDLE_IDENTIFIER` from the repo's Xcode project.
   With neither, or when the request isn't clearly a branch, tag, PR or workflow, ask which
   app and source: a guess builds the wrong app. Then `list_ci_products`, and `list_workflows` for the
   app. No product means Xcode Cloud is not set up for the app
   (`../../references/toolchain.md` §Apps and products); tell the user and stop.
2. **Pick or change the workflow.** Reuse one that already builds what the user wants.
   For a PR, take the app and workflow from the PR's own Xcode Cloud check
   (`<product> | <workflow>` in `gh pr checks`): a build in another app never shows on it.
   `../../references/workflow.md` §3 Start conditions and §4 Actions say what each can
   do. If the workflow must change, hand over to `app-store-connect:configure-ci`.
3. **Choose the source.** Branch or tag: `../../references/build-source.md` §Branches
   and tags with `list_git_references`. Pull request: §Pull requests. A build can only
   start from the workflow's own repository (§Repositories).
4. **Start the run.** `../../references/build-run.md` §Starting a build. Review, ask,
   then `--apply`; keep the new build run's id.
5. **Follow it.** `executionProgress` and `completionStatus`
   (`../../references/build-run.md` §CiBuildRun attributes), read no faster than once
   a minute (`../../references/requests.md` §Rate limits): one loop in the background when
   the agent can run one, otherwise `get_build_run` once per turn
   (`../../references/build-run.md` §Following a run). If it fails, hand over to
   `app-store-connect:diagnose`.
6. **Find the TestFlight build.** The workflow's TestFlight post-action is not visible
   in the API (`../../references/workflow.md` §9 Not in the API). Find the build with
   `../../references/testflight.md` §Find the build and wait for `VALID` the same way
   (`../../references/build-run.md` §Following a run).
7. **Hand over delivery.** Test notes, groups and external beta review are
   `app-store-connect:manage-testers` (from its step 5), so the rules for testers'
   personal data and beta review live in one place. Pass it the app, the build and the
   groups the user named.

## Done when

The user has the build run's number and result and the TestFlight build's state, and
delivery is handed to `app-store-connect:manage-testers`, or a clear statement of which
step is still waiting.

For questions outside these steps, start from `../../references/README.md`.
