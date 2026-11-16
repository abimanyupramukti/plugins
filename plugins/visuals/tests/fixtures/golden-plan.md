<!-- approved 2026-11-13T00:30:00.000Z by session golden -->

# Golden plan for the plan page
Outcome: the plan page renders the same bytes after the template is split into parts.
Type: Plan

## Changes for you
- new: a **stable** page
- same: plan pages look as they do today
- watch: nothing moves
- stops: byte drift

## Open
- Q1 needs-answer: keep the golden fixture small? → default: yes
- Q2 assumed: the fixture covers every section -> default: add a section when one is missing

## Steps
- S1 Lock the page
  files: plugins/workspace-harness/tests/plan-page-golden.test.mts
  done-when: `node --test plugins/workspace-harness/tests/` passes
  check: auto
- S2 Split the template
  files: plugins/workspace-harness/skills/visualize/template/core.html, plugins/workspace-harness/skills/visualize/template/plan.js
  done-when: the golden test still passes
  check: auto
- S3 Review the page
  files: none
  done-when: the user confirms the page looks the same
  check: manual
- S4 Blocked on review
  files: none
  done-when: the review is done
  check: manual
