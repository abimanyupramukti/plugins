"""Drop a redundant type prefix before static members, then put it back where the compiler objects.

usage: strip_type_prefix.py strip --types UIColor,Color [--skip SUBSTRING ...] <pathspec ...>
       strip_type_prefix.py restore <build.log>

strip:   rewrites `UIColor.blue500` -> `.blue500` in the git-tracked files matching the
         pathspecs, skipping lines a heuristic knows need the type (ShapeStyle/`Any`
         positions, untyped declarations, chains ending in another type), and saves
         every original line to .strip-state.json.
restore: puts back the original lines near every `file:line: error:` in the log.
Run it inside build_fix_loop.sh:
  strip_type_prefix.py strip --types UIColor,Color 'App/*.swift' 'Packages/*/Sources/*.swift'
  BUILD_CMD=... build_fix_loop.sh -- python3 strip_type_prefix.py restore
"""
import json, os, re, subprocess, sys

STATE = '.strip-state.json'
NEEDS_TYPE = re.compile(
    r'(?:^|[^\w.])\.\w+\.(?:cgColor|ciColor)\b'
    r'|\b(?:let|var)\s+\w+\s*=\s*\.\w'
    r'|\b(?:foregroundStyle|fill|stroke|strokeBorder|background|overlay|shadow|border)\(\s*\.\w+[\s,)]'
    r'|(?:^|[\[\s,(])\.\w+Color:\s*\.\w')

def strip(argv):
    types, skip, specs = None, ['Generated', '/Tests/'], []
    while argv:
        a = argv.pop(0)
        if a == '--types': types = argv.pop(0).split(',')
        elif a == '--skip': skip.append(argv.pop(0))
        else: specs.append(a)
    if not types or not specs:
        print(__doc__); sys.exit(2)
    pat = re.compile(r'(?<![\w.])(?:' + '|'.join(map(re.escape, types)) + r')(?=\.(?!self\b|init\b)[a-z_])')
    files = [f for f in subprocess.run(['git', 'ls-files', *specs], capture_output=True, text=True).stdout.split('\n')
             if f and not any(s in f for s in skip)]
    state, n = {}, 0
    for f in files:
        lines = open(f).read().split('\n'); changed = {}
        for i, line in enumerate(lines):
            if line.lstrip().startswith(('//', 'import ')):
                continue
            new = pat.sub('', line)
            if new != line and not NEEDS_TYPE.search(new):
                changed[i] = line; lines[i] = new; n += 1
        if changed:
            open(f, 'w').write('\n'.join(lines)); state[f] = changed
    json.dump(state, open(STATE, 'w'))
    print(f'stripped {n} line(s) in {len(state)} file(s); state in {STATE}')

def restore(log_path):
    state = json.load(open(STATE)); root = os.path.realpath(os.getcwd()) + '/'
    hits = {}
    for m in re.finditer(r'^(/[^:\n]+\.swift):(\d+):\d+: error:', open(log_path, errors='ignore').read(), re.M):
        hits.setdefault(os.path.realpath(m.group(1)).replace(root, ''), set()).add(int(m.group(2)) - 1)
    restored = 0
    for f, error_lines in hits.items():
        if f not in state:
            continue
        orig = {int(k): v for k, v in state[f].items()}
        lines = open(f).read().split('\n')
        for ln in error_lines:
            for k in ([ln] if ln in orig else [k for k in orig if abs(k - ln) <= 3]):
                if lines[k] != orig[k]:
                    lines[k] = orig[k]; restored += 1
        open(f, 'w').write('\n'.join(lines))
    print(f'restored {restored} line(s); {len([f for f in hits if f not in state])} file(s) with errors outside the stripped set')

if len(sys.argv) < 2 or sys.argv[1] in ('-h', '--help'):
    print(__doc__); sys.exit(0)
if sys.argv[1] == 'strip': strip(sys.argv[2:])
elif sys.argv[1] == 'restore' and len(sys.argv) == 3: restore(sys.argv[2])
else: print(__doc__); sys.exit(2)
