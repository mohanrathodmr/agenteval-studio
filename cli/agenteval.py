#!/usr/bin/env python3
"""AgentEval Studio CLI — stdlib-only rule-based eval runner.

Mirrors the browser evaluator (assets/js/evaluator.js) exactly: contains,
not-contains, regex, exact, JSON validity + keys, length bounds. No model
is called and there is no LLM judge; you supply saved model responses.

Usage:
  python3 cli/agenteval.py cli/example-suite.json cli/example-responses.json
  python3 cli/agenteval.py suite.json responses.json --threshold 80 --fail-under 90 --json
  python3 cli/agenteval.py suite.json responses.json --history runs.json   # + flakiness

Suite JSON: {"name": ..., "cases": [ {name, input, contains, notContains,
regex, exact, jsonValid, jsonKeys, minLen, maxLen} ]}  — or a full
AgentEval Studio export ({"suites": [...]}, pick one with --suite NAME).
Responses JSON: {"Case name": "response text", ...} or a list aligned
with the cases, or {"responses": [...]}.
History JSON: list of runs, each {"results": [{"caseName", "pass", "score"}]}
(as exported by the web app), used for per-case flakiness (flip rate).
"""
import argparse, json, re, statistics, sys
from pathlib import Path

def score_case(case, response, threshold=100):
    text = "" if response is None else str(response)
    lower, checks = text.lower(), []
    add = lambda rule, label, ok, detail="": checks.append(
        {"rule": rule, "label": label, "pass": bool(ok), "detail": detail})
    for n in case.get("contains") or []:
        if n: add("contains", f'Contains "{n}"', str(n).lower() in lower)
    for n in case.get("notContains") or []:
        if n: add("not-contains", f'Does not contain "{n}"', str(n).lower() not in lower)
    if case.get("regex"):
        try: ok, detail = bool(re.search(case["regex"], text, re.I)), ""
        except re.error as e: ok, detail = False, f"Invalid regex in test case: {e}"
        add("regex", f"Matches /{case['regex']}/i", ok, detail)
    if case.get("exact"):
        add("exact", "Exact match", text.strip() == str(case["exact"]).strip())
    if case.get("jsonValid"):
        cand = re.sub(r"```\s*$", "", re.sub(r"^```(?:json)?\s*", "", text.strip(), flags=re.I)).strip()
        try: parsed, ok, detail = json.loads(cand), True, ""
        except json.JSONDecodeError as e: parsed, ok, detail = None, False, str(e)
        add("json", "Valid JSON", ok, detail)
        for k in case.get("jsonKeys") or []:
            if k:
                has = ok and isinstance(parsed, dict) and k in parsed
                add("json-key", f'JSON has key "{k}"', has, "" if has else "Key missing or JSON invalid")
    length = len(text.strip())
    if (case.get("minLen") or 0) > 0: add("length", f"At least {case['minLen']} characters", length >= case["minLen"], f"{length} chars")
    if (case.get("maxLen") or 0) > 0: add("length", f"At most {case['maxLen']} characters", length <= case["maxLen"], f"{length} chars")
    if not checks:
        return {"score": 0, "pass": False, "checks": [{"rule": "none", "label": "No checks defined on this case", "pass": False, "detail": "Add at least one rule to the test case."}]}
    passed = sum(c["pass"] for c in checks)
    score = round(passed / len(checks) * 100)
    return {"score": score, "pass": score >= threshold, "checks": checks}

def summarize(results):
    total, passed = len(results), sum(r["pass"] for r in results)
    return {"total": total, "passed": passed, "failed": total - passed,
            "avgScore": round(statistics.fmean([r["score"] for r in results])) if total else 0,
            "passRate": round(passed / total * 100) if total else 0}

def flakiness(history):
    """Per-case flip rate across runs. <3 appearances = insufficient data."""
    seen = {}
    for run in history:
        for r in run.get("results", []):
            seen.setdefault(r["caseName"], []).append(bool(r["pass"]))
    out = []
    for name, outcomes in sorted(seen.items()):
        flips = sum(a != b for a, b in zip(outcomes, outcomes[1:]))
        rate = round(flips / (len(outcomes) - 1) * 100) if len(outcomes) > 1 else 0
        out.append({"caseName": name, "appearances": len(outcomes), "flips": flips,
                    "flakiness": rate if len(outcomes) >= 3 else None,
                    "classification": "insufficient data" if len(outcomes) < 3
                    else "flaky" if rate >= 25 else "stable"})
    return out

def load_suite(data, name=None):
    if isinstance(data, dict) and isinstance(data.get("suites"), list):
        suites = data["suites"]
        if name:
            match = [s for s in suites if s.get("name") == name]
            if not match: raise SystemExit(f"No suite named {name!r} in export.")
            return match[0]
        if len(suites) != 1: raise SystemExit("Export has multiple suites; pick one with --suite NAME.")
        return suites[0]
    if isinstance(data, dict) and isinstance(data.get("cases"), list): return data
    raise SystemExit("Suite JSON must be {name, cases:[...]} or an AgentEval export {suites:[...]}.")

def align_responses(cases, data):
    if isinstance(data, dict) and isinstance(data.get("responses"), list): data = data["responses"]
    if isinstance(data, list):
        return [data[i] if i < len(data) else "" for i in range(len(cases))]
    if isinstance(data, dict):
        return [data.get(c.get("name", ""), "") for c in cases]
    raise SystemExit("Responses JSON must be an object {caseName: text} or a list.")

def main(argv=None):
    ap = argparse.ArgumentParser(description="Score saved model responses against an AgentEval suite (rule-based, no API key).")
    ap.add_argument("suite"); ap.add_argument("responses")
    ap.add_argument("--suite", dest="suite_name", help="suite name inside a full export")
    ap.add_argument("--threshold", type=int, default=100, help="case pass threshold %% (default 100)")
    ap.add_argument("--fail-under", type=int, default=None, help="exit 1 if pass rate is below this %%")
    ap.add_argument("--history", help="runs JSON for per-case flakiness")
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    a = ap.parse_args(argv)
    suite = load_suite(json.loads(Path(a.suite).read_text()), a.suite_name)
    cases = suite.get("cases", [])
    responses = align_responses(cases, json.loads(Path(a.responses).read_text()))
    results = [{"caseName": c.get("name", "Untitled case"), **score_case(c, r, a.threshold)}
               for c, r in zip(cases, responses)]
    report = {"suite": suite.get("name", "Untitled suite"), "threshold": a.threshold,
              **summarize(results), "results": results}
    if a.history:
        hist = json.loads(Path(a.history).read_text())
        report["flakiness"] = flakiness(hist.get("runs", hist) if isinstance(hist, dict) else hist)
    if a.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        print(f"Suite: {report['suite']}  (threshold {a.threshold}%)")
        for r in results:
            print(f"  {'PASS' if r['pass'] else 'FAIL'}  {r['score']:>3}%  {r['caseName']}")
            for c in r["checks"]:
                if not c["pass"]: print(f"        x {c['label']}" + (f" — {c['detail']}" if c["detail"] else ""))
        print(f"Pass rate {report['passRate']}%  ({report['passed']}/{report['total']} cases, avg score {report['avgScore']}%)")
        for f in report.get("flakiness", []):
            print(f"  flakiness {f['caseName']}: {f['classification']}"
                  + (f" ({f['flakiness']}% flips, seen {f['appearances']}x)" if f["flakiness"] is not None else f" (seen {f['appearances']}x)"))
    if a.fail_under is not None and report["passRate"] < a.fail_under:
        print(f"FAIL: pass rate {report['passRate']}% is under --fail-under {a.fail_under}%", file=sys.stderr)
        return 1
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
