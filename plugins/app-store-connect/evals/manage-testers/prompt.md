---
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
---
For com.example.app: add alice@example.com and bob@example.com to our external group "Partners", give the group build 88, and send it to beta review. Also delete the old "Beta 2023" group. What I have:

```json
{"betaGroups":[
  {"id":"bg-partners","name":"Partners","isInternalGroup":false},
  {"id":"bg-2023","name":"Beta 2023","isInternalGroup":false},
  {"id":"bg-team","name":"Team","isInternalGroup":true}],
 "builds":[{"id":"b-88-aaaa","version":"88","processingState":"VALID","expired":false}],
 "betaTesters":[]}
```
Neither person exists as a tester yet.
