#!/usr/bin/env python3
"""Lint a migration PR title/body (and optionally the live PR) before it is shared.

usage: pr-lint.py --title T (--body-file F | --body B) [--stack-pos N] [--base BRANCH]
                  [--deny REGEX ...] [--prefix PREFIX] [--pr NUMBER] [--mandatory-label L ...]
                  [--forbid-label L ...]

Fails (exit 1) on:
  - deny patterns (personal tracker ids/links from the plan file), local paths,
    scratch paths (.context/, /tmp/), "Claude", "Co-Authored-By", "Refs:" trailers
  - stack-state phrases (replaces, merge order, stacked on, base of this PR, …)
  - any #n inside "Related PR" that is a later stack PR (PR number > this PR's, with --pr)
  - a title without "(#N)" (and N != --stack-pos when given)
  - with --title: no "Evidence" section, or one without a "Review:" line
    (the review results from the migrate skill's Review step)
With --pr it also reads the live PR via gh: assignee present, mandatory labels
present, forbidden labels absent, base == --base, head starts with --prefix.
Commit messages: pipe `git log --format=%B <base>..` into --body-file - .
"""
import argparse, json, re, subprocess, sys

ap = argparse.ArgumentParser(add_help=False)
ap.add_argument('--title', default='')
ap.add_argument('--body')
ap.add_argument('--body-file')
ap.add_argument('--stack-pos', type=int)
ap.add_argument('--base')
ap.add_argument('--deny', action='append', default=[])
ap.add_argument('--prefix')
ap.add_argument('--pr', type=int)
ap.add_argument('--mandatory-label', action='append', default=[])
ap.add_argument('--forbid-label', action='append', default=[])
ap.add_argument('-h', '--help', action='store_true')
a = ap.parse_args()
if a.help or (a.body is None and a.body_file is None and not a.title):
    print(__doc__); sys.exit(0 if a.help else 2)

body = a.body or ''
if a.body_file:
    body = sys.stdin.read() if a.body_file == '-' else open(a.body_file).read()
text = a.title + '\n' + body
problems = []

ALWAYS = [r'/Users/', r'/home/\w+', r'\.context/', r'(?<![\w.])/tmp/', r'\bClaude\b', r'Co-Authored-By', r'(?m)^Refs?:',
          r'linear\.app/']
for pat in ALWAYS + a.deny:
    for m in re.finditer(pat, text):
        line = text[:m.start()].count('\n') + 1
        problems.append(f'line {line}: private or local reference /{pat}/: "{m.group(0)}"')

STACK_STATE = [r'\breplaces #?\d', r'\bmerge order\b', r'\bstacked on\b', r'\bbase of this PR\b', r'\bclosed when the branch\b',
               r'\balready used by #', r'\bmerge (this )?(after|before)\b']
for pat in STACK_STATE:
    for m in re.finditer(pat, text, re.I):
        problems.append(f'stack-state text goes stale on rebase: "{m.group(0)}"')

t = re.search(r'\(#(\d+)\)\s*$', a.title)
if a.title and not t:
    problems.append('title must end with "(#N)" — the PR\'s stack position')
elif t and a.stack_pos is not None and int(t.group(1)) != a.stack_pos:
    problems.append(f'title says (#{t.group(1)}) but stack position is {a.stack_pos}')

if a.title:
    ev = re.search(r'(?ims)^#+\s*evidence[^\n]*\n(.*?)(?=^#+\s|\Z)', body)
    if not ev:
        problems.append('body has no Evidence section; it must hold the verify result and a "Review:" line')
    elif not re.search(r'(?im)^\s*(?:[-*]\s*)?(?:\*\*)?review(?:\*\*)?:', ev.group(1)):
        problems.append('Evidence has no "Review:" line — run the Review step and record its results')

rel = re.search(r'(?ims)^#+\s*related pr[^\n]*\n(.*?)(?=^#+\s|\Z)', body)
if rel and a.pr:
    later = [n for n in map(int, re.findall(r'#(\d+)', rel.group(1))) if n >= a.pr]
    if later:
        problems.append(f'Related PR lists PR(s) not earlier than #{a.pr}: {later} — list only earlier PRs')

if a.pr:
    try:
        pr = json.loads(subprocess.run(['gh', 'pr', 'view', str(a.pr), '--json', 'assignees,labels,baseRefName,headRefName'],
                                       capture_output=True, text=True, check=True).stdout)
    except Exception as e:
        problems.append(f'could not read PR #{a.pr} with gh: {e}')
    else:
        labels = {l['name'] for l in pr['labels']}
        if not pr['assignees']:
            problems.append('PR has no assignee (use --add-assignee @me)')
        if not labels:
            problems.append('PR has no labels')
        for l in a.mandatory_label:
            if l not in labels:
                problems.append(f'missing mandatory label "{l}"')
        for l in a.forbid_label:
            if l in labels:
                problems.append(f'label "{l}" belongs to reviewers; remove it')
        if a.base and pr['baseRefName'] != a.base:
            problems.append(f'base is {pr["baseRefName"]}, expected {a.base}')
        if a.prefix and not pr['headRefName'].startswith(a.prefix):
            problems.append(f'head {pr["headRefName"]} does not start with {a.prefix}')

if problems:
    print('pr-lint: FAIL'); print('\n'.join(f'  - {p}' for p in problems)); sys.exit(1)
print('pr-lint: OK')
