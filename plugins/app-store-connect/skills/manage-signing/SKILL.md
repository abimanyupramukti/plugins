---
name: manage-signing
description: >-
  Lists, creates, revokes and deletes signing assets in App Store Connect, with
  an explicit yes before each change. Use when the user wants to list, create
  or revoke certificates, create or refresh provisioning profiles (including an
  invalid one), create bundle IDs and capabilities, or register or disable a
  device. For a wrong or individual API key, use app-store-connect:setup.
---

# Manage certificates, profiles, bundle IDs and devices

Goal: signing assets listed, created or removed with the user's explicit yes, and
profiles that work for the intended certificates and devices. `asc` means
`node <this file's directory>/../../scripts/asc.mts`.

## Rules

- There is no MCP tool for signing; read with `asc GET <path>`.
- Before any write, show the review table and wait for a yes:
  `../../references/writes.md` §Review before a write.
- With each `--apply`, pass `--summary '<what this write does, in plain words>'` and
  `--step <n>/<total>` for its place in the plan you showed. Claude Code's apply hook
  shows both in its confirmation prompt. If the user declines there, don't send the write
  again; ask what to change.
- Ask separately before revoking a certificate (profiles that contain it stop
  working), deleting a profile, deleting a bundle ID, and disabling a device. Put the
  consequence in the question, and wait.
- Never print or save key material in the chat. `asc` hides certificate and profile
  content; `--content-file <new file>` saves it, decoded, to a file the user names. The
  private key for a certificate stays on the user's machine; the user supplies the
  signing request.
- Take endpoints, fields and enum values from the references; look up a missing one with
  `fetch-doc.mts` (`../../references/docs-lookup.md` §Fetching a page).
- Name the team's app, bundle ID and certificate back to the user before the first
  write. Several assets can share a display name.

## Steps

1. **Check the key.** Individual keys cannot reach these endpoints:
   `../../references/signing.md` §Access limits. If the key is wrong, hand over to
   `app-store-connect:setup`.
2. **Take stock.** List what exists, with expiry dates, and flag what is expired or
   invalid: certificates, profiles and devices from `../../references/signing.md`
   §Certificates, §Profiles and §Devices.
3. **Create a certificate.** Ask the user for the signing request and the type, then
   `../../references/signing.md` §Certificates. Save the content with
   `--content-file`, on the create or on a later `GET` of that one certificate.
4. **Create a bundle ID or enable a capability.** `../../references/signing.md`
   §Bundle IDs and capabilities. Look the capability type up before sending it.
5. **Register a device.** Ask for the name, platform and UDID:
   `../../references/signing.md` §Devices. There is no delete; disable instead.
6. **Create or refresh a profile.** `../../references/signing.md` §Profiles. List its
   certificates and devices in the review table. To fix an invalid profile, replace it as
   that section describes.
7. **Revoke or delete.** Before revoking a certificate, list the profiles that use it and
   show them, then ask separately. The same for a profile an app still
   uses. A bundle ID that an app in App Store Connect uses can't be deleted: say so
   instead of asking.
8. **Verify.** Read the resource again after each write and report its state and
   expiry.

## Done when

The user sees each created, changed or removed item read back from the API, and any
profile that still needs regenerating or downloading is named.

For questions outside these steps, start from `../../references/README.md`.
