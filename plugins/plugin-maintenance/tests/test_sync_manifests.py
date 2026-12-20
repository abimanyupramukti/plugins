import contextlib
import importlib.util
import io
import json
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent.parent / "scripts" / "sync_manifests.py"
spec = importlib.util.spec_from_file_location("sync_manifests", SCRIPT)
sync_manifests = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync_manifests)

NEUTRAL = {
    "schemaVersion": "1.0",
    "name": "demo",
    "version": "0.1.0",
    "description": "A demo plugin.",
    "author": {"name": "Someone"},
    "repository": "https://example.com/demo",
    "license": "MIT",
    "keywords": ["demo"],
    "interface": {"displayName": "Demo", "longDescription": "Neutral text."},
}
CLAUDE = {**{key: NEUTRAL[key] for key in sync_manifests.SHARED_FIELDS}, "displayName": "Demo", "homepage": "https://example.com", "agents": ["./agents/a.md"]}
CODEX = {
    **{key: NEUTRAL[key] for key in sync_manifests.SHARED_FIELDS},
    "version": "0.1.0+codex.20260101000000",
    "interface": {"displayName": "Demo", "longDescription": "Codex text."},
}
CATALOG = {"name": "demo-market", "plugins": [{"name": "demo", "displayName": "Demo", "description": "A demo plugin.", "keywords": ["demo"], "path": "./plugins/demo"}]}


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n")


def read(path):
    return json.loads(path.read_text())


def run(*args):
    with contextlib.redirect_stdout(io.StringIO()) as output:
        code = sync_manifests.main([str(arg) for arg in args])
    return code, output.getvalue()


class SyncManifestsTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.plugin = self.root / "plugins" / "demo"
        write(self.plugin / "plugin.json", NEUTRAL)
        write(self.plugin / ".claude-plugin" / "plugin.json", CLAUDE)
        write(self.plugin / ".codex-plugin" / "plugin.json", CODEX)
        write(self.root / "marketplace.json", CATALOG)

    def tearDown(self):
        self.temp.cleanup()

    def test_in_sync_repo_passes_check(self):
        code, output = run("--check", self.root)
        self.assertEqual(code, 0, output)

    def test_check_fails_on_drift_and_passes_after_sync(self):
        write(self.plugin / ".claude-plugin" / "plugin.json", {**CLAUDE, "version": "0.0.9"})
        write(self.root / "marketplace.json", {**CATALOG, "plugins": [{**CATALOG["plugins"][0], "keywords": []}]})
        code, output = run("--check", self.root)
        self.assertEqual(code, 1)
        self.assertIn(".claude-plugin/plugin.json: version", output)
        self.assertIn("marketplace.json: demo.keywords", output)
        self.assertEqual(run(self.root)[0], 0)
        self.assertEqual(run("--check", self.root)[0], 0)
        self.assertEqual(read(self.plugin / ".claude-plugin" / "plugin.json")["version"], "0.1.0")

    def test_sync_keeps_adapter_only_fields(self):
        write(self.plugin / "plugin.json", {**NEUTRAL, "description": "New text."})
        run(self.root)
        claude = read(self.plugin / ".claude-plugin" / "plugin.json")
        codex = read(self.plugin / ".codex-plugin" / "plugin.json")
        self.assertEqual(claude["description"], "New text.")
        self.assertEqual(claude["agents"], ["./agents/a.md"])
        self.assertEqual(codex["interface"]["longDescription"], "Codex text.")
        self.assertEqual(codex["version"], CODEX["version"])

    def test_display_name_reaches_every_manifest(self):
        write(self.plugin / "plugin.json", {**NEUTRAL, "interface": {**NEUTRAL["interface"], "displayName": "Demo iOS"}})
        write(self.plugin / ".claude-plugin" / "plugin.json", {key: CLAUDE[key] for key in CLAUDE if key != "displayName"})
        code, output = run("--check", self.root)
        self.assertEqual(code, 1)
        self.assertIn(".claude-plugin/plugin.json: displayName", output)
        run(self.root)
        codex = read(self.plugin / ".codex-plugin" / "plugin.json")
        self.assertEqual(read(self.plugin / ".claude-plugin" / "plugin.json")["displayName"], "Demo iOS")
        self.assertEqual(codex["interface"], {"displayName": "Demo iOS", "longDescription": "Codex text."})
        self.assertNotIn("displayName", codex)
        self.assertEqual(read(self.root / "marketplace.json")["plugins"][0]["displayName"], "Demo iOS")

    def test_bump_updates_every_manifest_and_refreshes_codex_timestamp(self):
        code, _ = run("--bump", "demo=minor", self.root)
        self.assertEqual(code, 0)
        self.assertEqual(read(self.plugin / "plugin.json")["version"], "0.2.0")
        self.assertEqual(read(self.plugin / ".claude-plugin" / "plugin.json")["version"], "0.2.0")
        codex_version = read(self.plugin / ".codex-plugin" / "plugin.json")["version"]
        self.assertRegex(codex_version, r"^0\.2\.0\+codex\.\d{14}$")
        self.assertNotEqual(codex_version, "0.2.0+codex.20260101000000")
        self.assertEqual(run("--check", self.root)[0], 0)

    def test_bump_rejects_unknown_part(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            run("--bump", "demo=huge", self.root)


if __name__ == "__main__":
    unittest.main()
