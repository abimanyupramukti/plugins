---
name: setup
description: >-
  Gets the user's App Store Connect API key working for this plugin's MCP
  tools, this plugin's request helper and their own scripts. Use when starting
  with the API, creating an API key or signing a JWT, paging or including
  related data in their own requests, or on "credentials not configured", 401,
  403, 429 or CORS errors.
---

# Set up App Store Connect API access

Goal: the user's key works, from the plugin's MCP tools, from `asc`, and from their own
code if they want that. `asc` means `node <this file's directory>/../../scripts/asc.mts`.
This skill only reads from Apple; the one thing it writes is local credential files,
through a helper the user runs.

## Rules

- Never ask the user to paste a private key into the chat, and never open or print
  files under `~/.appstoreconnect/`. Passing the key's path is enough.
- Facts come from the references. If an endpoint or field is missing there, look it up
  with `fetch-doc.mts` (`../../references/docs-lookup.md` §Fetching a page); do not guess.

## Steps

1. **Check whether it already works.** Call the MCP tool `list_apps` with a small
   limit, or run `asc GET '/v1/apps?limit=1'`. Data back: tell the user and go to step 5
   only if they asked about their own code. "Credentials not configured": continue. A
   401 or 403: jump to step 6.
2. **Choose the key.** Team or individual: `../../references/auth.md` §Keys: team vs
   individual. Say what an individual key cannot do (provisioning, which
   `app-store-connect:manage-signing` needs). The user creates the key in App Store
   Connect; the `.p8` downloads once, so ask them to keep it.
3. **Run the setup helper.** It is interactive, so the user runs it themselves, for
   example `! node <plugin root>/mcp/setup.mts` in Claude Code. What it writes and the
   environment overrides: `../../references/auth.md` §Credentials this plugin reads.
   `<plugin root>` is two directories above this file.
4. **Restart the session** so the MCP server picks up the key, then repeat step 1.
5. **Sign a token in the user's own code.** Pick the language from
   `../../references/auth.md` §Signing code, with the claims in §Token claims and the
   lifetime rules in §Lifetime and scope. For a read-only CI dashboard that must outlive
   20 minutes, §Lifetime and scope covers scoped long-lived tokens. Keep the key out of
   the repository, per §Where to keep the key.
6. **Fix an error.**
   - 401: walk `../../references/auth.md` §Diagnosing a 401 in order, asking the user
     for the claims and signature length, never the key.
   - 403: the key's role does not allow the request; say which role the call needs if
     the docs name one.
   - 429: `../../references/requests.md` §Rate limits; wait, do not loop.
   - CORS in a browser: `../../references/requests.md` §No CORS.
7. **Help with requests.** Paging, `include` and `fields` in the user's code:
   `../../references/requests.md` §Paging and §JSON:API shape.
8. **Confirm.** Run one read (step 1) from the path the user cares about and show the
   result.

## Done when

A read request returns data from the path the user cares about, or the user knows the
single remaining thing they have to do (create a key, run the helper, restart).

For questions outside these steps, start from `../../references/README.md`.
