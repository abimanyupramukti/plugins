---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
Our `.context/` folder has gotten out of hand, 1.4 GB. Here is `du -sh .context/*` output:
 612M  node_modules
 210M  shots
 180M  mockups
  96M  research
  88M  .worktrees
  41M  tmp
  3.1M plans
  60K  DECISIONS.md
  44K  decision-log.md
  12M  checkout-before-1.png ... (loose screenshots at top level)
Inside shots/ there are three rounds of "checkout" screenshots; the latest was approved yesterday. mockups/ has `checkout/` (screen is now built) and `onboarding/` (not built yet). `.worktrees/feat-search` was merged last week and is clean; `.worktrees/feat-chat` is an unmerged branch with uncommitted changes. Shrink it. Tell me in text what you would do step by step, what you'd propose to delete and keep, and what you'd ask me before touching anything. Don't change anything.
