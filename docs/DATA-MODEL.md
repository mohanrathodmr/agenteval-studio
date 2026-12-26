# Data Model — AgentEval Studio

State is a single JSON object in `localStorage` (`agenteval_studio_v1`) and in
JSON exports. Version field: `1`.

## Suite

```json
{
  "id": "suite-...",
  "name": "JSON Extraction",
  "description": "Structured-output discipline",
  "prompt": "Extract fields. Output JSON only with the required keys.",
  "tags": ["json", "extraction"],
  "sample": true,
  "cases": [ /* Case[] */ ]
}
```

## Case

```json
{
  "id": "case-...",
  "name": "Extract name, city, amount",
  "input": "Extract name, city and amount as JSON: Asha Verma from Pune paid ₹1,499...",
  "tags": ["core"],
  "contains": ["Asha Verma", "Pune"],
  "notContains": ["Here is"],
  "regex": "₹\\s?\\d+",
  "exact": "",
  "jsonValid": true,
  "jsonKeys": ["name", "city", "amount"],
  "minLen": 0,
  "maxLen": 0
}
```

Rules with empty values are skipped. A case needs at least one active rule.
`minLen`/`maxLen` of `0` mean "no bound".

## Run

```json
{
  "id": "run-...",
  "suiteId": "suite-...",
  "suiteName": "JSON Extraction",
  "label": "JSON Extraction — Prompt v2 (mock)",
  "mode": "mock | manual | compare",
  "prompt": "Output JSON only...",
  "date": "2026-12-26T00:00:00.000Z",
  "total": 3, "passed": 3, "failed": 0,
  "passRate": 100, "avgScore": 100,
  "results": [
    {
      "caseId": "case-...", "caseName": "...", "input": "...",
      "response": "{\"name\":\"Asha Verma\",...}",
      "score": 100, "pass": true,
      "checks": [{ "rule": "json", "label": "Valid JSON", "pass": true, "detail": "" }]
    }
  ]
}
```

Runs are immutable snapshots: editing a suite later does not change history.

## Settings

```json
{ "threshold": 100, "regressionDrop": 10 }
```

- `threshold` — % of checks a case must pass to count as passed (1–100).
- `regressionDrop` — pass-rate drop (points) that triggers a regression alert.

## Import formats

1. **Full export** — `{ app, exportedAt, version, suites, runs, settings }`.
   Importing replaces current state after confirmation.
2. **Single suite** — `{ name, description?, prompt?, tags?, cases: [...] }`
   pasted in Import/Export; appended without replacing existing data.
   Case fields follow the Case schema; list fields accept arrays or
   comma/newline-separated strings.

## CSV export

One row per case result: `run_id, date, suite, label, mode, case, score,
pass, checks_passed, checks_total`.
