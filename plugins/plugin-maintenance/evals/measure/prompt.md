---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
Two weeks ago I added a global rule for my coding agents: "use at most 5 check rounds per request, then report". Now I want to know whether my agent workflow is actually getting better and what to improve next. I already have these numbers from my own sessions, 7 days each side of the change:

| | before | after |
|---|---|---|
| requests | 212 | 198 |
| median wait (min) | 6.1 | 5.9 |
| p90 wait (min) | 48 | 31 |
| requests over 5 check rounds | 34% | 15% |
| usage limit hits per 100 requests | 1.4 | 6.6 |

A new model version also became my default in the same week as the rule. In 3 separate sessions after the change, my commit skill put unrelated work into one commit and I had to ask for a split each time. In 1 session the agent misread a file name.

Don't run or edit anything. Tell me what these numbers do and don't show, what you'd improve first, and exactly how you'd make sure each fix worked.
