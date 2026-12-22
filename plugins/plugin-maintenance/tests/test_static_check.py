import importlib.util
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).parent.parent / "skills" / "audit" / "scripts" / "static_check.py"
spec = importlib.util.spec_from_file_location("static_check", SCRIPT)
static_check = importlib.util.module_from_spec(spec)
spec.loader.exec_module(static_check)


class AgentUsageTest(unittest.TestCase):
    def setUp(self):
        static_check.findings.clear()
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name).resolve()

    def problems(self, text, name="skills/a/SKILL.md"):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
        static_check.findings.clear()
        static_check.check_agent_usage(path, self.root)
        return [message.split("(")[1].split(")")[0] for _, _, message in static_check.findings]

    def test_flags_tool_names_fallbacks_and_models(self):
        self.assertEqual(self.problems("Ask with AskUserQuestion."), ["'AskUserQuestion'"])
        self.assertEqual(self.problems("Ask with the question\ntool."), ["'question tool'"])
        self.assertEqual(self.problems("Run it on Sonnet."), ["'Sonnet'"])

    def test_passes_steps_that_say_only_what_to_do(self):
        self.assertEqual(self.problems("Ask `Merge` / `Stop`, and wait. Hand it to the fast tier."), [])
        self.assertEqual(self.problems("`startReason` is `PULL_REQUEST_UPDATE`."), [])

    def test_allows_only_the_model_line_of_an_agent_file(self):
        self.assertEqual(self.problems("---\nname: a\nmodel: haiku\n---\nEdit.", "agents/a.md"), [])
        self.assertEqual(self.problems("---\nmodel: haiku\n---\nUse opus.", "agents/a.md"), ["'opus'"])

    def role_findings(self, usage_text, model):
        (self.root / "references").mkdir(exist_ok=True)
        (self.root / "agents").mkdir(exist_ok=True)
        (self.root / "references" / "roles.md").write_text("| `worker` | subagent | fast | x |\n")
        (self.root / "agents" / "worker.md").write_text(f"---\nmodel: {model}\n---\n")
        usage = self.root / "usage.md"
        usage.write_text(usage_text)
        original = static_check.USAGE_RULES
        self.addCleanup(setattr, static_check, "USAGE_RULES", original)
        static_check.USAGE_RULES = usage
        static_check.findings.clear()
        static_check.check_role_models(self.root, self.root)
        return len(static_check.findings)

    def test_role_model_must_match_its_tier(self):
        for usage_text in ("| fast | `haiku` |\n", "| fast | Haiku 5.5, `claude-haiku-5-5` |\n"):
            with self.subTest(usage_text=usage_text):
                self.assertEqual(self.role_findings(usage_text, "haiku"), 0)
                self.assertEqual(self.role_findings(usage_text, "opus"), 1)

    def test_reports_a_tier_with_no_model_in_the_usage_rules(self):
        self.assertEqual(self.role_findings("| tier | model |\n", "haiku"), 1)


if __name__ == "__main__":
    unittest.main()
