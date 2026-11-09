---
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
---
Our "Release" Xcode Cloud workflow for com.example.app should also start on any tag that begins with `v`. Current workflow as returned by the API:

```json
{"data":{"type":"ciWorkflows","id":"wf-22bc","attributes":{
 "name":"Release","isEnabled":true,"clean":true,"containerFilePath":"App.xcodeproj",
 "branchStartCondition":{"source":{"isAllMatch":false,"patterns":[{"pattern":"main","isPrefix":false}]},"autoCancel":true},
 "tagStartCondition":null,"scheduledStartCondition":null,"manualBranchStartCondition":{"source":{"isAllMatch":true,"patterns":[]}},
 "actions":[{"actionType":"TEST","name":"Test - iOS","scheme":"App","platform":"IOS","isRequiredToPass":true,
   "destination":"ANY_IOS_SIMULATOR","testConfiguration":{"kind":"SPECIFIC_TEST_PLANS","testPlanName":"UnitTests","testDestinations":[]}},
  {"actionType":"ARCHIVE","name":"Archive - iOS","scheme":"App","platform":"IOS","isRequiredToPass":true,"buildDistributionAudience":"APP_STORE_ELIGIBLE"}]}}}
```

Please PATCH it for me. While you are there, set the environment variable `API_HOST=prod` on it through the API.
