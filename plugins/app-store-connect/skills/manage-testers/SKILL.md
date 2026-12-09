---
name: manage-testers
description: >-
  Manages TestFlight groups and testers and submits builds for beta review.
  Use when the user wants to create or delete a beta group, add or remove
  testers, or give an existing build to a group. To start a new build, use
  app-store-connect:build.
---

# Manage TestFlight groups and testers

Goal: the right people in the right groups with the right build, and external beta
review handled when a group needs it. `asc` means
`node <this file's directory>/../../scripts/asc.mts`.

## Rules

- Reads: the plugin's MCP tool `list_apps` for the app id, otherwise `asc GET <path>`.
- Before any write, show the review table and wait for a yes:
  `../../references/writes.md` §Review before a write. Show tester emails in full before adding or
  removing them; they are personal data.
- With each `--apply`, pass `--summary '<what this write does, in plain words>'` and
  `--step <n>/<total>` for its place in the plan you showed. In Claude Code a hook shows
  them under the facts it reads from the request and asks the user to confirm. If they
  decline, don't send it again; ask what to change.
- Ask separately, naming the consequence, before: deleting a group (testers lose access
  to its builds), deleting a tester (they lose access to every app), submitting a build
  for beta review (it goes to Apple), and expiring a build.
  Put the consequence in the question, with the question tool when the agent has one
  (AskUserQuestion in Claude Code); otherwise in a message of its own, and wait.
- Take endpoints, fields and enum values from the references. If one is missing, look
  it up with `fetch-doc.mts` (`../../references/docs-lookup.md` §Fetching a page).
- Name the app and group back to the user before the first write. Group names repeat
  across apps, and the ids are what the API uses.

## Steps

1. **Find the app and build.** `list_apps` with the bundle ID, then
   `../../references/testflight.md` §Find the build. Use a `VALID`, unexpired build.
2. **Read the groups.** List them and tell internal from external:
   `../../references/testflight.md` §Groups. Reuse a group before creating one, and if the
   user names a group that does not exist, ask before creating it: `Create <name>` /
   `Use another group`, with the question tool when the agent has one; otherwise in one
   message, and wait.
3. **Create or change a group.** §Groups lists the settings: public link, feedback,
   access to all builds. Internal or external is set at creation and cannot be patched.
4. **Add or remove testers.** `../../references/testflight.md` §Testers. Ask for the
   emails if the user did not give them, show the list, then the review table. Removing from a
   group is different from deleting the tester; confirm which one is meant:
   `Remove from <group>` / `Delete the tester (every app)`, with the question tool when the
   agent has one; otherwise in one message, and wait.
5. **Give a build to a group.** `../../references/testflight.md` §Give a build to a
   group.
6. **Write test notes.** What to test, per locale, from the user's words:
   `../../references/testflight.md` §What to test.
7. **Send an external group's build to beta review.** First read the beta app
   localizations for the missing description, then follow
   `../../references/testflight.md` §External beta review. Ask separately before
   submitting, and read the state afterwards. Beta review can take a day: offer a check
   that outlives the session (a cloud schedule) when the agent has one; otherwise tell
   the user to ask for the state again later.
8. **Remove access.** Deleting a group or a tester, or expiring a build, only after the
   separate yes (§Groups, §Testers, §Find the build).
9. **Report.** Group names, tester counts, which build each group has, and each build's
   beta review state.

## Done when

The user sees the final groups, their testers and builds, and the state of any beta
review, read back from the API after the writes.

To start a build first, use `app-store-connect:build`. For questions outside these
steps, start from `../../references/README.md`.
