# Responsibility: tests for aura_team.py: how a project profile extends, replaces and changes the generic team, and
# what its checks refuse. Run: python -m unittest discover plugin/tools/tests
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import aura_team  # noqa: E402


class ProfileTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.repo = Path(self.tmp.name)
        for rel in (".aura/process.md", ".aura/roles/developer.md", ".aura/steps/batch.md", ".aura/steps/audit.md",
                    ".claude/agents/game-designer.md", ".claude/agents/art-agent.md"):
            (self.repo / rel).parent.mkdir(parents=True, exist_ok=True)
            (self.repo / rel).write_text("x", encoding="utf-8")

    def tearDown(self):
        self.tmp.cleanup()

    def resolve(self, profile: dict) -> dict:
        (self.repo / ".aura" / "project.json").write_text(json.dumps(profile), encoding="utf-8")
        return aura_team.resolve(self.repo)

    def problems(self, profile: dict) -> list[str]:
        with self.assertRaises(aura_team.ProfileError) as caught:
            self.resolve(profile)
        return caught.exception.problems

    @staticmethod
    def whats(role: dict) -> list[str]:
        return [f["what"] for f in role["instructions"]]

    def test_defaults_without_changes(self):
        team = self.resolve({"name": "P"})
        self.assertEqual(set(team["roles"]), {"designer", "architect", "developer", "reviewer", "integrator"})
        self.assertEqual(team["roles"]["developer"]["agent"], "aura:developer")
        self.assertEqual(self.whats(team["roles"]["developer"]), ["Aura agent conventions", "developer method"])
        self.assertEqual(set(team["outlines"]), {"design-goal", "system-feature", "content-feature"})

    def test_extending_a_role_adds_project_files_after_the_method(self):
        team = self.resolve({"name": "P", "process": ".aura/process.md",
                             "roles": {"developer": {"additions": ".aura/roles/developer.md"}}})
        self.assertEqual(self.whats(team["roles"]["developer"]),
                         ["Aura agent conventions", "developer method", "project process", "developer additions"])
        self.assertEqual(team["roles"]["developer"]["source"], "plugin")
        self.assertIn("project process", self.whats(team["roles"]["reviewer"]))

    def test_replacing_a_role_keeps_the_method_unless_dropped(self):
        team = self.resolve({"name": "P", "roles": {"designer": {"agent": "game-designer"},
                                                    "architect": {"agent": "game-designer", "method": False}}})
        self.assertEqual(team["roles"]["designer"]["agent"], "game-designer")
        self.assertEqual(team["roles"]["designer"]["source"], "project")
        self.assertIn("designer method", self.whats(team["roles"]["designer"]))
        self.assertNotIn("architect method", self.whats(team["roles"]["architect"]))
        self.assertEqual(team["roles"]["designer"]["model"], "opus")

    def test_a_new_role_with_a_queue(self):
        team = self.resolve({"name": "P", "roles": {"art": {"agent": "art-agent", "model": "sonnet", "queue": "art"}}})
        self.assertEqual(team["roles"]["art"]["queue"], "art")

    def test_outline_remove_insert_patch_and_global_step_patch(self):
        team = self.resolve({
            "name": "P",
            "steps": {"batch-gate": {"instructions": [".aura/steps/batch.md"], "brief": "Quick only."}},
            "outlines": {"system-feature": {
                "remove": ["feature-review"],
                "insert": [{"after": "feature-gate", "step": {"id": "ui-audit", "role": "developer",
                                                               "instructions": [".aura/steps/audit.md"]}}],
                "patch": {"feature-gate": {"brief": "Also screenshots.", "model": "opus"}}}}})
        steps = {s["id"]: s for s in team["outlines"]["system-feature"]["steps"]}
        ids = [s["id"] for s in team["outlines"]["system-feature"]["steps"]]
        self.assertNotIn("feature-review", ids)
        self.assertEqual(ids[ids.index("feature-gate") + 1], "ui-audit")
        self.assertEqual(steps["feature-gate"]["brief"], "Also screenshots.")
        self.assertEqual(steps["feature-gate"]["model"], "opus")
        self.assertTrue(steps["ui-audit"]["instructions"][0]["path"].endswith("audit.md"))
        for kind in ("design-goal", "system-feature", "content-feature"):
            batch = next(s for s in team["outlines"][kind]["steps"] if s["id"] == "batch-gate")
            self.assertEqual(batch["brief"], "Quick only.")
            self.assertEqual(len(batch["instructions"]), 1)

    def test_a_new_outline_from_a_base(self):
        team = self.resolve({"name": "P", "outlines": {"playtest": {
            "title": "Play-test", "base": "content-feature",
            "insert": [{"before": "stories", "step": {"id": "playthrough", "gate": "person"}}]}}})
        ids = [s["id"] for s in team["outlines"]["playtest"]["steps"]]
        self.assertEqual(ids[0], "playthrough")
        self.assertEqual(team["outlines"]["playtest"]["title"], "Play-test")

    def test_a_new_outline_with_its_own_steps(self):
        team = self.resolve({"name": "P", "outlines": {"spike": {"steps": [
            {"id": "a", "role": "architect"}, {"id": "b", "gate": "person"}]}}})
        self.assertEqual([s["id"] for s in team["outlines"]["spike"]["steps"]], ["a", "b"])

    def test_replace_instructions(self):
        team = self.resolve({"name": "P", "steps": {"batch-gate": {"instructions": [".aura/steps/batch.md"]}},
                             "outlines": {"content-feature": {"patch": {"batch-gate": {
                                 "replaceInstructions": True, "brief": "Only this."}}}}})
        batch = next(s for s in team["outlines"]["content-feature"]["steps"] if s["id"] == "batch-gate")
        self.assertEqual(batch["brief"], "Only this.")
        # the global patch applies after the outline's own, so its file is added back
        self.assertEqual(len(batch["instructions"]), 1)

    def test_checks_report_every_problem(self):
        problems = self.problems({
            "wrong": 1,
            "roles": {"developer": {"additions": ".aura/missing.md", "colour": "red"},
                      "tester": {"model": "sonnet"},
                      "designer": {"agent": "nobody"}},
            "steps": {"nowhere": {"brief": "x"}},
            "outlines": {"system-feature": {"remove": ["ghost"],
                                            "insert": [{"after": "ghost", "step": {"id": "x"}}],
                                            "patch": {"ghost": {}, "feature-gate": {"role": "tester", "gate": "maybe"}}},
                         "loop": {"base": "loop2"}, "loop2": {"base": "loop"}, "orphan": {}}})
        text = "\n".join(problems)
        for expected in ("unknown profile setting 'wrong'", "name: the project's name is required",
                         "file not found: .aura/missing.md", "unknown setting 'colour'",
                         "roles.tester: a role the plugin doesn't define needs an 'agent'", "agent 'nobody' not found",
                         "steps.nowhere: no outline has a step", "remove: no step 'ghost'",
                         "no step 'ghost' to insert next to", "patch: no step 'ghost'",
                         "role 'tester' is not a role", "gate must be one of", "goes round in a circle",
                         "outlines.orphan: no plugin outline called 'orphan'"):
            self.assertIn(expected, text)

    def test_fingerprint_follows_the_profile(self):
        first = self.resolve({"name": "P"})["profileHash"]
        self.assertEqual(first, aura_team.fingerprint(self.repo))
        self.assertNotEqual(first, self.resolve({"name": "Q"})["profileHash"])

    def test_missing_profile_uses_defaults_named_after_the_folder(self):
        team = aura_team.resolve(self.repo)
        self.assertEqual(team["project"], self.repo.name)


class OutlineTests(unittest.TestCase):
    class Recorder:
        def __init__(self):
            self.calls = []

        def send(self, method, path, body=None):
            self.calls.append((method, path, body))
            return {}

    def test_lays_out_epic_then_steps_in_order_with_blocked_by(self):
        team = {"outlines": {"k": {"steps": [{"id": "a", "role": "architect"}, {"id": "g", "gate": "person"},
                                             {"id": "s", "type": "epic", "container": True},
                                             {"id": "f", "after": ["a", "s"]}]}}}
        api = self.Recorder()
        keys = aura_team.lay_out(team, "k", "SCOPE", None, "F", "Thing", api)
        self.assertEqual(keys, ["F", "F-a", "F-g", "F-s", "F-f"])
        nodes = [c[2] for c in api.calls if c[1] == "/api/nodes"]
        self.assertEqual(nodes[0]["parentKey"], "SCOPE")
        self.assertEqual(nodes[2]["tags"], "gate,user")
        self.assertEqual(nodes[2]["properties"]["gateKind"], "person")
        self.assertTrue(nodes[3]["properties"]["container"])
        edges = [(c[1], c[2]["target"]) for c in api.calls if c[1].endswith("/edges")]
        self.assertEqual(edges, [("/api/nodes/F-g/edges", "F-a"), ("/api/nodes/F-s/edges", "F-g"),
                                 ("/api/nodes/F-f/edges", "F-a"), ("/api/nodes/F-f/edges", "F-s")])


if __name__ == "__main__":
    unittest.main()
