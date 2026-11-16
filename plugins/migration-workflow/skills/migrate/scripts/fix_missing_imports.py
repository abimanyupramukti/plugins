"""Add the imports the compiler asks for under member import visibility (SE-0444).

usage: fix_missing_imports.py [--skip SUBSTRING ...] <build.log>

Reads "missing import of defining module 'X'" errors, adds `import X` to each
reported file in sorted position, and leaves third-party / DerivedData files alone.
"""
import collections, re, sys

args = sys.argv[1:]
skip = ['/SourcePackages/checkouts/', '/DerivedData/']
while args and args[0] == '--skip':
    skip.append(args[1]); args = args[2:]
if len(args) != 1 or args[0] in ('-h', '--help'):
    print(__doc__); sys.exit(0 if args and args[0] in ('-h', '--help') else 2)

log = open(args[0], errors='ignore').read()
need = collections.defaultdict(set)
for m in re.finditer(r"^(/[^:\n]+\.swift):\d+:\d+: error: .*?missing import of defining module '(\w+)'", log, re.M):
    need[m.group(1)].add(m.group(2))

IMPORT = re.compile(r'^(?:@\w+(?:\([^)]*\))?\s+)*import\s+(?:class |struct |enum |protocol |func |var |typealias )?(\w+)')
added = 0
for path, modules in need.items():
    if any(s in path for s in skip):
        continue
    lines = open(path).read().split('\n')
    have = {m.group(1) for l in lines if (m := IMPORT.match(l))}
    for module in sorted(modules - have):
        idx = [i for i, l in enumerate(lines) if IMPORT.match(l)]
        if idx:
            plain = [i for i in idx if lines[i].startswith('import ')]
            names = [IMPORT.match(lines[i]).group(1) for i in plain]
            later = [i for i, n in zip(plain, names) if n > module]
            pos = later[0] if later and names == sorted(names) else idx[-1] + 1
            lines.insert(pos, f'import {module}')
        else:
            i = 0
            while i < len(lines) and (lines[i].startswith('//') or not lines[i].strip()):
                i += 1
            lines[i:i] = [f'import {module}', '']
        added += 1
    open(path, 'w').write('\n'.join(lines))
print(f'files {len(need)}, imports added {added}')
