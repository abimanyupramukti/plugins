---
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
---
Build the `release/2.4` branch with our "QA Build" workflow for com.example.app and get the result to the "QA" external TestFlight group with the note "Check login and checkout". Data I already pulled:

list_workflows:
```json
[{"id":"wf-7f3a","name":"QA Build","isEnabled":true,"startConditions":["manual branch"]},
 {"id":"wf-22bc","name":"Release","isEnabled":true,"startConditions":["tag"]}]
```
list_git_references for the workflow's repository:
```json
[{"id":"ref-111","name":"main","kind":"BRANCH"},
 {"id":"ref-222","name":"release/2.4","kind":"BRANCH"},
 {"id":"ref-333","name":"release/2.3","kind":"BRANCH","isDeleted":true}]
```
TestFlight groups: `{"id":"bg-qa","name":"QA","isInternalGroup":false}`, `{"id":"bg-team","name":"Team","isInternalGroup":true}`.
