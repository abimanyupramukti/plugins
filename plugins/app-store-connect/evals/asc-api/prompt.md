---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
I wrote this Node script to list all my apps from the App Store Connect API and it keeps returning 401 NOT_AUTHORIZED even though the key is right. It also only returns the first page. Can you fix it? I'm also thinking of calling it straight from my React dashboard in the browser.

```js
import crypto from 'node:crypto'
import fs from 'node:fs'

const key = fs.readFileSync(process.env.P8_PATH)
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const now = Math.floor(Date.now() / 1000)
const head = b64({ alg: 'ES256', kid: process.env.KEY_ID, typ: 'JWT' })
const body = b64({ iss: process.env.ISSUER_ID, iat: now, exp: now + 3600, aud: 'appstoreconnect-v1' })
const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), key).toString('base64url')
const jwt = `${head}.${body}.${sig}`

const res = await fetch('https://api.appstoreconnect.apple.com/v1/apps?limit=500', {
  headers: { Authorization: `Bearer ${jwt}` },
})
console.log((await res.json()).data.length)
```
