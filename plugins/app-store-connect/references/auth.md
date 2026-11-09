# Authenticating with an App Store Connect API key

How to make a key, sign the ES256 token, and fix a 401. Every request carries
`Authorization: Bearer <JWT>`.

Source: `generating-tokens-for-api-requests`, `creating-api-keys-for-app-store-connect-api`
`[docs 2026-11-09]`; unchanged since `[docs 2026-10-09]`.

## Contents

- Keys: team vs individual
- Token claims
- Lifetime and scope
- Signing code: Node, browser (WebCrypto), Python, shell
- Where to keep the key
- Credentials this plugin reads
- Diagnosing a 401

## Keys: team vs individual

| | Team key | Individual key |
|---|---|---|
| Created in | Users and Access → Integrations → App Store Connect API → Team Keys (Admin only) | Your user profile → Individual API Key |
| Access | All apps, limited by the role you pick | The user's own apps and roles |
| Payload | `iss` = issuer ID | `sub` = `"user"`, no `iss` |
| Cannot | — | Provisioning endpoints, Sales and Finance, `notarytool` |

The `.p8` private key downloads **once**; Apple keeps no copy. The issuer ID is shown
at the top of the Integrations tab; the key ID is in the key's row.

## Token claims

Header:

```json
{ "alg": "ES256", "kid": "<KEY_ID>", "typ": "JWT" }
```

Payload (team key):

```json
{ "iss": "<ISSUER_ID>", "iat": 1760000000, "exp": 1760001200, "aud": "appstoreconnect-v1" }
```

Optional `scope`: an array of `"GET /v1/path?query"` strings. A scoped token is
rejected for any request that matches none of them; `limit`, `cursor`, and `sort` are
ignored when matching, and query order does not matter.

## Lifetime and scope

Apple computes lifetime as `exp - iat`.

- Default maximum: **20 minutes**. Longer is rejected.
- Up to **six months** is accepted only when the token has a `scope`, the scope lists
  only `GET` requests, and every scoped resource allows long-lived tokens: Build
  Actions, Build Runs, Git References, Issues, macOS Versions, Products, Providers,
  Power and Performance Metrics and Logs, Pull Requests, Repositories, Test Results,
  Workflows, Xcode Versions. This suits a read-only CI dashboard.
- Reuse a token for many requests; refresh about a minute before `exp`. Do not sign
  one per request.

## Signing code

All three produce the same compact JWT: `base64url(header).base64url(payload).base64url(signature)`,
where the signature is ES256 over the first two parts and is the raw 64-byte `r‖s`.
Node's `crypto.sign` returns DER unless you pass `dsaEncoding: 'ieee-p1363'`, and a DER
signature gets a 401 even with the right key. WebCrypto already returns the raw form.

### Node (no dependencies)

```ts
import { createPrivateKey, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'

const b64url = (data: Buffer | string) => Buffer.from(data).toString('base64url')

export function ascToken(issuerId: string, keyId: string, p8Path: string, lifetimeSeconds = 1200) {
  const now = Math.floor(Date.now() / 1000)
  const header = b64url(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }))
  const payload = b64url(JSON.stringify({ iss: issuerId, iat: now, exp: now + lifetimeSeconds, aud: 'appstoreconnect-v1' }))
  const key = createPrivateKey(readFileSync(p8Path, 'utf8'))
  // ieee-p1363 = raw r||s. The default ('der') produces a signature Apple rejects.
  const signature = sign('sha256', Buffer.from(`${header}.${payload}`), { key, dsaEncoding: 'ieee-p1363' })
  return `${header}.${payload}.${b64url(signature)}`
}
```

### Browser or Deno (WebCrypto)

WebCrypto's ECDSA output is already raw `r‖s`; no conversion is needed.

```ts
const pemToDer = (pem: string) =>
  Uint8Array.from(atob(pem.replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0))
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const text = (value: unknown) => b64url(new TextEncoder().encode(JSON.stringify(value)))

export async function ascToken(issuerId: string, keyId: string, p8: string) {
  const now = Math.floor(Date.now() / 1000)
  const signingInput = `${text({ alg: 'ES256', kid: keyId, typ: 'JWT' })}.${text({ iss: issuerId, iat: now, exp: now + 1200, aud: 'appstoreconnect-v1' })}`
  const key = await crypto.subtle.importKey('pkcs8', pemToDer(p8), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(signingInput))
  return `${signingInput}.${b64url(new Uint8Array(signature))}`
}
```

A browser still cannot *call* the API (no CORS), and anyone who can open the page can
read a key stored in it. Use this only behind a proxy you control, with the key held
locally by the user.

### Python (PyJWT + cryptography)

```python
import time, jwt  # pip install pyjwt cryptography

def asc_token(issuer_id: str, key_id: str, p8_path: str) -> str:
    now = int(time.time())
    with open(p8_path) as f:
        return jwt.encode(
            {"iss": issuer_id, "iat": now, "exp": now + 1200, "aud": "appstoreconnect-v1"},
            f.read(), algorithm="ES256", headers={"kid": key_id},
        )
```

PyJWT emits the raw signature form for ES256.

### Shell

There is no reliable one-liner: `openssl dgst -sign` emits DER, which must be
converted to raw `r‖s`. Call the Node or Python version from the shell instead.

## Where to keep the key

- On a developer machine: `~/.appstoreconnect/private_keys/AuthKey_<KEY_ID>.p8`, mode
  `600`. Apple's `altool` searches `./private_keys`, `~/private_keys`, `~/.private_keys`,
  and `~/.appstoreconnect/private_keys` for `AuthKey_<KEY_ID>.p8`, so other tools find it too.
- In CI: a secret environment variable holding the PEM text, written to a temp file
  (mode 600) at job start.
- Never in a repository, a chat transcript, or a log line. If it leaks, revoke it in
  App Store Connect; a revoked key cannot be restored.

## Credentials this plugin reads

`mcp/setup.mts` asks for the issuer ID and key ID, copies the `.p8` to
`~/.appstoreconnect/private_keys/AuthKey_<KEY_ID>.p8`, writes
`~/.appstoreconnect/config.json`, and makes one test request. It is interactive, so
the user runs it (in Claude Code: `! node <plugin root>/mcp/setup.mts`); restart the
session afterwards so the MCP server reloads. The environment variables
`ASC_ISSUER_ID`, `ASC_KEY_ID`, and `ASC_PRIVATE_KEY_PATH` override the config file field
by field. An individual key has no issuer ID: pass `--individual` or leave it empty. Never ask for the
private key in chat.

## Diagnosing a 401

Check in this order:

1. `exp - iat` ≤ 1200, and the machine clock is right (`iat` in the future fails).
2. `aud` is exactly `appstoreconnect-v1`.
3. `kid` matches the key that signed it; `iss` is the issuer ID, not the key ID or team ID.
4. The signature is raw 64 bytes (base64url of 86 characters), not DER (~96 characters).
5. The key is still active and its role allows the endpoint (a 403 more often means role).
