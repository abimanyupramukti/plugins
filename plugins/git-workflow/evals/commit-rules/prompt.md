---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
I need to commit a dependency bump (lodash 4.17.20 -> 4.17.21 in package.json). Here is what I found in the repo:

`git log --oneline -5`:
a1b2c3d chore: bump lodash to 4.17.20
b2c3d4e chore: update eslint
c3d4e5f fix: handle null user
d4e5f6a feat: add profile page
e5f6a7b chore: bump typescript

commitlint.config.js in the repo root:
module.exports = { extends: ['@commitlint/config-conventional'], rules: { 'type-enum': [2, 'always', ['feat','fix','docs','refactor','test','build','ci','perf','revert']] } };

Which commit message should I use? Answer with the message.
