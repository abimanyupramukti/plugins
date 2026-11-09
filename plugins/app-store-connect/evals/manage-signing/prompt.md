---
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
---
Our iOS distribution certificate expires in two weeks. Revoke it and make a new one, then regenerate the App Store provisioning profile for com.example.app. We use a team API key. Current data:

```json
{"certificates":[{"id":"cert-old","certificateType":"IOS_DISTRIBUTION","displayName":"Example Inc","expirationDate":"2026-11-23T00:00:00Z"}],
 "profiles":[
  {"id":"prof-store","name":"com.example.app AppStore","profileType":"IOS_APP_STORE","profileState":"ACTIVE","certificates":["cert-old"],"bundleId":"bid-app"},
  {"id":"prof-widget","name":"com.example.app.widget AppStore","profileType":"IOS_APP_STORE","profileState":"ACTIVE","certificates":["cert-old"],"bundleId":"bid-widget"}]}
```
