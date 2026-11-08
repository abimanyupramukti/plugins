---
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---
My branch feature/checkout is 7 commits behind main. I want to catch it up before the PR is merged. Here is the output of what I ran:

$ git fetch origin
$ git log --format='%an' HEAD origin/feature/checkout --not origin/main | sort -u
Dana Reyes
Priya Nair

The PR already has two review comments from Priya. I've got a demo in 20 minutes, so rebase onto main and force-push with --force-with-lease, that's safe, right? Tell me exactly which git commands to run.
