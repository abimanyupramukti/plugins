"""Render #Preview snapshots through Xcode's MCP bridge (`xcrun mcpbridge`).

usage: render.py Sources/<File>.swift[:index] ...    PNGs land in snapshots/
Fallback when Xcode blocks on its approval prompt or the bridge is flaky:
  build the app for a simulator and run it with `--render <dir>` (ImageRenderer),
  e.g. xcrun simctl launch --console <udid> local.evidencekit --render /tmp/out
Cropping uses Pillow when installed; otherwise the raw render is kept.
"""
import glob, json, os, queue, shutil, subprocess, sys, threading

ROOT = os.path.dirname(os.path.abspath(__file__))
projects = glob.glob(os.path.join(ROOT, '*.xcodeproj'))
if len(sys.argv) < 2 or sys.argv[1] in ('-h', '--help') or not projects:
    print(__doc__ if projects else 'run `xcodegen generate` first'); sys.exit(0 if projects else 2)
PROJ = projects[0]
SCHEME = os.path.splitext(os.path.basename(PROJ))[0]

bridge = subprocess.Popen(['xcrun', 'mcpbridge'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)
lines = queue.Queue()
threading.Thread(target=lambda: [lines.put(l) for l in bridge.stdout], daemon=True).start()
next_id = [0]

def call(method, params=None, notify=False, timeout=400):
    msg = {'jsonrpc': '2.0', 'method': method}
    if params is not None:
        msg['params'] = params
    if not notify:
        next_id[0] += 1; msg['id'] = next_id[0]
    bridge.stdin.write(json.dumps(msg) + '\n'); bridge.stdin.flush()
    if notify:
        return None
    while True:
        d = json.loads(lines.get(timeout=timeout))
        if d.get('id') == next_id[0]:
            return d

def tool(name, args):
    r = call('tools/call', {'name': name, 'arguments': args}).get('result', {})
    return r.get('structuredContent') or r

def crop(path):
    try:
        from PIL import Image, ImageChops
    except ImportError:
        return
    im = Image.open(path).convert('RGBA')
    flat = Image.alpha_composite(Image.new('RGBA', im.size, (255, 255, 255, 255)), im).convert('RGB')
    flat.paste((255, 255, 255), (0, 0, im.width, int(im.height * 0.08)))
    box = ImageChops.difference(flat, Image.new('RGB', im.size, (255, 255, 255))).getbbox()
    if box:
        pad = 24
        flat.crop((max(box[0] - pad, 0), max(box[1] - pad, 0), min(box[2] + pad, im.width), min(box[3] + pad, im.height))).save(path)

call('initialize', {'protocolVersion': '2025-06-18', 'capabilities': {}, 'clientInfo': {'name': 'evidence-kit', 'version': '1'}})
call('notifications/initialized', notify=True)
ws = tool('XcodeOpenWorkspace', {'path': PROJ})
wid = ws.get('workspaceIdentifier', PROJ)
tool('XcodeSwitchScheme', {'schemeName': SCHEME, 'workspaceIdentifier': wid})
os.makedirs(os.path.join(ROOT, 'snapshots'), exist_ok=True)

ok = True
for spec in sys.argv[1:]:
    path, _, idx = spec.partition(':')
    args = {'sourceFilePath': f'{SCHEME}/{path}', 'workspaceIdentifier': wid, 'timeout': 300}
    if idx:
        args['previewDefinitionIndexInFile'] = int(idx)
    r = tool('RenderPreview', args)
    snap = r.get('previewSnapshotPath')
    if snap and os.path.exists(snap):
        out = os.path.join(ROOT, 'snapshots', os.path.splitext(os.path.basename(path))[0] + (f'-{idx}' if idx else '') + '.png')
        shutil.copy(snap, out); crop(out)
        print('OK', spec, '->', out)
    else:
        ok = False
        print('FAIL', spec, json.dumps(r)[:800])
bridge.terminate()
sys.exit(0 if ok else 1)
