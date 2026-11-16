"""Add opaque colour sets to an asset catalog folder.

usage: add_colorset.py <Colors.xcassets> <Folder or .> name=RRGGBB [name=RRGGBB ...]
       [--dark name=RRGGBB ...]   (adds a dark appearance to the named sets)

Creates the folder (no namespace, so generated names stay flat) and one
<name>.colorset per argument with sRGB components. It does NOT run the code
generator or touch tests — afterwards: run the generator, add value-table and
fixture rows, bump count assertions, and get the user's OK before any of this
(never add a colour without it).
"""
import json, os, sys

def components(hexv):
    h = hexv.lstrip('#').upper()
    return {'alpha': '1.000', 'blue': f'0x{h[4:6]}', 'green': f'0x{h[2:4]}', 'red': f'0x{h[0:2]}'}

def write(path, data):
    with open(path, 'w') as f:
        f.write(json.dumps(data, indent=2).replace('": ', '" : ') + '\n')

args = sys.argv[1:]
if len(args) < 3 or args[0] in ('-h', '--help'):
    print(__doc__); sys.exit(0 if args and args[0] in ('-h', '--help') else 2)
catalog, folder, rest = args[0], args[1], args[2:]
dark = {}
if '--dark' in rest:
    i = rest.index('--dark')
    dark = dict(a.split('=') for a in rest[i + 1:]); rest = rest[:i]
base = catalog if folder == '.' else os.path.join(catalog, folder)
os.makedirs(base, exist_ok=True)
if folder != '.' and not os.path.exists(os.path.join(base, 'Contents.json')):
    write(os.path.join(base, 'Contents.json'), {'info': {'author': 'xcode', 'version': 1}})
for arg in rest:
    name, hexv = arg.split('=')
    colors = [{'color': {'color-space': 'srgb', 'components': components(hexv)}, 'idiom': 'universal'}]
    if name in dark:
        colors.append({'appearances': [{'appearance': 'luminosity', 'value': 'dark'}],
                       'color': {'color-space': 'srgb', 'components': components(dark[name])}, 'idiom': 'universal'})
    d = os.path.join(base, f'{name}.colorset')
    os.makedirs(d, exist_ok=True)
    write(os.path.join(d, 'Contents.json'), {'colors': colors, 'info': {'author': 'xcode', 'version': 1}})
    print('added', os.path.relpath(d, catalog))
