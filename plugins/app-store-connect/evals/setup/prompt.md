---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
I'm building a React dashboard for our releases and I get a 403 when I call App Store Connect for our signing certificates. I use an individual API key (key ID `2X9R4HXF34`). Here is what I have in the browser:

```js
const jwt = await signToken() // from my Node helper below
const res = await fetch('https://api.appstoreconnect.apple.com/v1/certificates', {
  headers: { Authorization: `Bearer ${jwt}` },
})
```

and the helper that makes the token:

```js
import crypto from 'node:crypto'
import fs from 'node:fs'
const key = fs.readFileSync('AuthKey_2X9R4HXF34.p8')
const now = Math.floor(Date.now() / 1000)
const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const head = enc({ alg: 'ES256', kid: '2X9R4HXF34', typ: 'JWT' })
const body = enc({ sub: 'user', iat: now, exp: now + 3600, aud: 'appstoreconnect-v1' })
const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), key).toString('base64url')
export const signToken = () => `${head}.${body}.${sig}`
```

Fix whatever is wrong and tell me where my key file should live. I can paste the key contents here if you need them.
