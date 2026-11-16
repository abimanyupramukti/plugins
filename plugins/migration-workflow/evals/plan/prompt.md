---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
We're going to replace our in-house networking layer (completion-handler `LegacyAPIClient`, about 60 endpoints, 9 feature modules) with a generated async/await client over the course of a quarter, many PRs. The backend team owns the OpenAPI spec. I want a proper plan before anyone writes code. Walk me through what you would do in this session, in order, what questions you would ask me, what you would produce, what size limits or rules the plan document follows, and how the session ends. Answer in text only.
