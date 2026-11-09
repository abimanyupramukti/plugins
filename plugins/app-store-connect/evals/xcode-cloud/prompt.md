---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
We have 40 apps on Xcode Cloud and I want a script that makes every app's "Release" workflow match a template: same Xcode version, same start conditions, same TestFlight post-action, and an env var `API_BASE_URL` per environment. My plan is to `GET /v1/ciWorkflows` to find them, build the full workflow JSON from my template file, and PATCH each one. Sketch the approach and the key API calls. Don't run anything.
