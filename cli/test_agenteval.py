import json, sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from agenteval import score_case, summarize, flakiness, load_suite, align_responses, main

class ScoreCase(unittest.TestCase):
    def test_contains_case_insensitive(self):
        r = score_case({"contains": ["Refund"]}, "your REFUND is ready")
        self.assertEqual((r["score"], r["pass"]), (100, True))
    def test_missing_and_forbidden(self):
        r = score_case({"contains": ["7 days"], "notContains": ["guaranteed"]}, "guaranteed refund")
        self.assertEqual(r["score"], 0)
    def test_regex_and_invalid_regex(self):
        self.assertTrue(score_case({"regex": r"₹\s?\d+"}, "fee ₹299")["pass"])
        self.assertFalse(score_case({"regex": "("}, "x")["pass"])
    def test_json_fenced_and_keys(self):
        r = score_case({"jsonValid": True, "jsonKeys": ["name"]}, '```json\n{"name":"Mohan"}\n```')
        self.assertTrue(r["pass"])
        self.assertFalse(score_case({"jsonValid": True, "jsonKeys": ["city"]}, '{"name":"Mohan"}')["pass"])
    def test_exact_length_threshold(self):
        self.assertTrue(score_case({"exact": "yes"}, "  yes ")["pass"])
        r = score_case({"contains": ["a"], "minLen": 50}, "a")
        self.assertEqual(r["score"], 50); self.assertTrue(score_case({"contains": ["a"], "minLen": 50}, "a", 50)["pass"])
    def test_no_checks_scores_zero(self):
        self.assertEqual(score_case({}, "anything")["score"], 0)

class Report(unittest.TestCase):
    def test_summarize(self):
        s = summarize([{"pass": True, "score": 100}, {"pass": False, "score": 50}])
        self.assertEqual((s["passRate"], s["avgScore"]), (50, 75))
    def test_flakiness_needs_three(self):
        hist = [{"results": [{"caseName": "A", "pass": p}]} for p in (True, False, True)]
        f = flakiness(hist)[0]
        self.assertEqual((f["flips"], f["flakiness"], f["classification"]), (2, 100, "flaky"))
        self.assertEqual(flakiness(hist[:2])[0]["classification"], "insufficient data")
    def test_load_and_align(self):
        suite = load_suite({"suites": [{"name": "S", "cases": [{"name": "A"}]}]})
        self.assertEqual(align_responses(suite["cases"], {"A": "hi"}), ["hi"])
        self.assertEqual(align_responses(suite["cases"], []), [""])
    def test_example_files_pass_and_gate(self):
        here = Path(__file__).parent
        self.assertEqual(main([str(here/"example-suite.json"), str(here/"example-responses.json"), "--fail-under", "100"]), 0)

if __name__ == "__main__":
    unittest.main()
