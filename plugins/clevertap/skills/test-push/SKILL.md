---
name: test-push
description: >-
  Use when sending a CleverTap test push to a device running the 99.co iOS app
  (debug or Dev/TestFlight build), when a test push didn't arrive or didn't open
  the right screen, when finding which install/objectId is the user's phone, or
  when testing push deep links (routed 99.co links, in-app web view, home,
  other-environment and external links). Also when setting up the plugin's
  CleverTap passcode or a clevertap tool says setup is required.
---

# CleverTap test push

The `clevertap` MCP tools reach only the TEST project (`TEST-7Z6-5Z4-R56Z`,
region sg1). Production can't be reached.

## Never touch the passcode

- Don't read, print, export or pass the passcode, and don't call the CleverTap
  API with curl. All requests go through the MCP tools.
- Setup missing, a 401, or a locked keychain → tell the user to run the setup
  command from the tool's message **in their own terminal**. Don't run it
  yourself, because it prompts for the secret.
- After setup and a session restart, call `find_devices` once to prove the
  tools can read the Keychain.

## Flow

1. **Find the install.** Call `find_devices` with the user's identity or
   email. Every reinstall makes a new objectId and retires the old token, so
   target `newest`, never an identity. One login can show up as two
   identities; if the phone isn't listed, try the email or the other identity.
   If `newest` is missing, show the devices (model, app version, token yes/no,
   last launch) and ask which one is the phone.
2. **Confirm the attributes.** Before every send, confirm these with the
   user. Skip any the user already stated in this conversation:
   - target device: identity, objectId, model, app version
   - build: `debug` (NinetyNineDev, APNs sandbox) or `dev`
     (NinetyNineAdhoc / TestFlight, APNs production)
   - title and body
   - deep link and custom key-values
3. **Preview.** Call `preview_push` and show the user the summary it returns.
   Wait for an explicit OK.
4. **Send.** Call `send_push` with the `previewId`. A previewId sends once and
   expires after 10 minutes. CleverTap only queues the push; there's no
   per-device result.
5. **Verify.** Ask the user what the phone showed, and call `check_delivery`.

## When a push doesn't arrive

The API never exposes APNs reasons. Don't state a cause as fact; go through
the likely causes in order:

1. Profile events lag. Wait a minute and run `check_delivery` again.
2. Wrong install: the token was retired by a reinstall (APNs 410 "device
   token no longer valid"). Re-run `find_devices`.
3. APNs mode mismatch (`BadDeviceToken`): a debug build needs sandbox, and a
   Dev/TestFlight build needs production. Both builds share the TEST project,
   so check which build is installed.
4. The device has notifications off, is offline, or the app never registered
   (logout calls `unregisterForRemoteNotifications`, and normal launches don't
   re-register).

For the real reason, send the user to the dashboard: Campaigns → the
`mcp-test-push` send → Stats → Errors.

## Deep-link matrix

To test deep links, use [references/deep-link-matrix.md](references/deep-link-matrix.md).

1. Confirm the target, build and the list of cases once.
2. Then send one case at a time: preview, OK, send, ask the user what opened,
   record pass/fail.
3. Log the run to `.context/clevertap-runs/<YYYY-MM-DD>.md` in the current
   workspace, with the build, the objectId, and one row per case (case, URL,
   expected, actual, pass/fail). Never write push tokens there.
