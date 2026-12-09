---
name: configure-ci
description: >-
  Changes, creates or copies Xcode Cloud workflows without losing settings the
  API cannot see. Use when the user wants a workflow's start condition, Xcode
  or macOS version, actions or environment variables changed, a ci_post_clone
  script, or workflows synced across apps.
---

# Configure Xcode Cloud workflows

Goal: workflows changed or created without losing settings the user did not mention,
and an honest checklist for what the API cannot reach. `asc` means
`node <this file's directory>/../../scripts/asc.mts`.

## Rules

- Reads: the plugin's MCP tools (`list_ci_products`, `list_workflows`, `get_workflow`,
  `list_xcode_versions`, `list_repositories`), otherwise `asc GET <path>`.
- Before any write, show the review table with a diff against the remote workflow and
  wait for a yes: `../../references/writes.md` §Review before a write.
- With each `--apply`, pass `--summary '<what this write does, in plain words>'` and
  `--step <n>/<total>` for its place in the plan you showed. In Claude Code a hook shows
  them under the facts it reads from the request and asks the user to confirm. If they
  decline, don't send it again; ask what to change.
- Ask separately before a write that replaces an array (`actions` left out are lost),
  before changing a workflow's Xcode or macOS version (the build environment changes),
  and before any DELETE (it cannot be undone).
  Put the consequence in the question, with the question tool when the agent has one
  (AskUserQuestion in Claude Code); otherwise in a message of its own, and wait.
- The API has no environment variables, secrets or post-actions. Say so and give a
  checklist; never write a secret value into a file or a request.
- Take endpoints, fields and enum values from the references. If one is missing, look
  it up with `fetch-doc.mts` (`../../references/docs-lookup.md` §Fetching a page).

## Steps

1. **Read before you write.** `get_workflow`, or `asc GET
   '/v1/ciWorkflows/{id}?include=xcodeVersion,macOsVersion'`. Keep the response; every
   later step starts from it (`../../references/workflow.md` §7 Updating without losing
   data).
2. **Decide what changes.** Start conditions: `../../references/workflow.md` §3. Actions
   and test plans: §4. There are seven start conditions, not three, and omitting a key
   differs from sending `null`.
3. **Check the toolchain.** Resolve "Xcode 27.2" to an id with `list_xcode_versions`
   (`../../references/toolchain.md` §Xcode and macOS versions) and send a compatible
   macOS version (`../../references/workflow.md` §5). Warn about custom aliases before
   touching versions.
4. **Build the body from the remote state,** overlaying only the requested change, and
   show the diff. Send it with `asc PATCH /v1/ciWorkflows/{id}` after the review.
5. **Create a new workflow** only when none fits: §6 Creating a workflow, with the
   repository from `../../references/build-source.md` §Repositories. A new workflow
   starts with no variables and no post-actions.
6. **Hand over the API gap.** Variables, secrets and post-actions:
   `../../references/workflow.md` §9 Not in the API and
   `../../references/environment-and-scripts.md` §1 The API gap. Give the user a
   checklist of names, workflows and secret or not.
7. **Scripts and variables.** `ci_scripts` rules and `CI_*` names:
   `../../references/environment-and-scripts.md` §5 and §6. Shared versus workflow
   variables: §2. Secrets: §3.
8. **Sync many apps.** `list_ci_products`, then read each app's workflow (step 1). Diff
   each against the template, show a table of differences per app, and write app by app
   after approval, one task per app in the task list when the agent has one (otherwise
   follow the table). The bootstrap-secret pattern for variables is
   `../../references/environment-and-scripts.md` §4.
9. **Verify.** After `--apply`, read the workflow again and compare with what you sent
   (`../../references/workflow.md` §7, last step). Report anything the server kept
   differently.

## Done when

Each changed workflow was re-read and matches the request, and the user holds the
checklist for everything the API could not set.

For questions outside these steps, start from `../../references/README.md`.
