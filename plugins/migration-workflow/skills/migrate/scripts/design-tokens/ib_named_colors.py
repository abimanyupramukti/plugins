"""Rewrite literal IB colours to named catalog colours.

usage: ib_named_colors.py <mapping.json> <catalog.xcassets> [--dry-run]

mapping.json: [{"file": "path/View.xib", "line": 42, "key": "backgroundColor", "name": "gray-900"}, ...]
  line/key identify the <color key="..."/> element (1-based line in the current file).

For every file it: replaces the element with <color key=".." name=".."/>, adds the
"Named colors" capability, and adds a sorted <namedColor> fallback in <resources>
with the catalog's sRGB value (so package XIBs, which can't see the catalog,
render the right light value). Classify sites by the colour ibtool renders, not
the XML text: older XIBs store Generic RGB that converts at build time.
Opaque colours only — IB alpha on a named colour is dropped at runtime.
"""
import collections, glob, json, os, re, sys

args = [a for a in sys.argv[1:] if a != '--dry-run']
dry = '--dry-run' in sys.argv
if len(args) != 2:
    print(__doc__); sys.exit(2)
mapping, catalog = json.load(open(args[0])), args[1]

def catalog_rgb(name):
    hits = glob.glob(os.path.join(catalog, '**', f'{name}.colorset', 'Contents.json'), recursive=True)
    if not hits:
        sys.exit(f'no colour set named {name} in {catalog}')
    c = json.load(open(hits[0]))['colors'][0]['color']['components']
    val = lambda v: int(v, 16) / 255 if v.startswith('0x') else float(v)
    return [val(c[k]) for k in ('red', 'green', 'blue')]

by_file = collections.defaultdict(list)
for m in mapping:
    by_file[m['file']].append(m)

for path, items in by_file.items():
    lines = open(path).read().split('\n')
    for m in items:
        new, n = re.subn(r'<color key="' + re.escape(m['key']) + r'"[^>]*?/>', f'<color key="{m["key"]}" name="{m["name"]}"/>', lines[m['line'] - 1], count=1)
        if n != 1:
            sys.exit(f'{path}:{m["line"]}: no <color key="{m["key"]}"> element')
        lines[m['line'] - 1] = new
    s = '\n'.join(lines)
    if '<capability name="Named colors"' not in s:
        s = re.sub(r'(\n(\s*)<capability name="[^"]+" minToolsVersion="[^"]+"/>)', r'\n\2<capability name="Named colors" minToolsVersion="9.0"/>\1', s, count=1)
    for name in sorted({m['name'] for m in items}):
        if f'<namedColor name="{name}">' in s:
            continue
        r, g, b = catalog_rgb(name)
        block = (f'        <namedColor name="{name}">\n'
                 f'            <color red="{r!r}" green="{g!r}" blue="{b!r}" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>\n'
                 f'        </namedColor>\n')
        later = [x for x in re.findall(r'        <namedColor name="([^"]+)">\n', s) if x > name]
        if later:
            s = s.replace(f'        <namedColor name="{later[0]}">\n', block + f'        <namedColor name="{later[0]}">\n', 1)
        elif '        <systemColor ' in s:
            s = s.replace('        <systemColor ', block + '        <systemColor ', 1)
        elif '    </resources>\n' in s:
            s = s.replace('    </resources>\n', block + '    </resources>\n', 1)
        else:
            s = re.sub(r'(\n</document>)', '\n    <resources>\n' + block + '    </resources>\\1', s, count=1)
    if not dry:
        open(path, 'w').write(s)
    print(('would rewrite' if dry else 'rewrote'), path, len(items), 'site(s)')
