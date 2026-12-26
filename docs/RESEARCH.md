# Research Notes — Why AgentEval Studio Exists

## The pain: prompt changes without evidence

Anyone building with LLMs hits the same loop: tweak a prompt, try 2–3 inputs
by hand, feel it is "better", ship it — and silently break a case that used
to work. Common failure modes:

- **No regression memory.** Yesterday's good behaviour is not re-checked.
- **Cherry-picked examples.** The inputs you try are the ones you just fixed.
- **Non-determinism.** The same prompt passes once and fails next time;
  single runs hide flaky cases.
- **Vibes over rules.** "Looks better" cannot be diffed, trended, or shared.
- **Cost/key friction.** Serious eval tooling often assumes API keys, paid
  accounts, Python environments, or sending data to a third-party service —
  a real barrier for students and privacy-sensitive work.

## Existing tools and the gap

| Category | Examples (representative) | Strength | Gap for this audience |
| --- | --- | --- | --- |
| LLM-judge platforms | Hosted eval dashboards | Rich quality judging | Account + API keys + cost; data leaves the device |
| Python eval frameworks | promptfoo, deepeval, Ragas-style toolkits | Powerful, CI-friendly | Install/config overhead; assumes API access; steep for beginners |
| Benchmark suites | Academic task benchmarks | Comparable scores | Measure models, not *your* prompt on *your* cases |
| Spreadsheets | Manual pass/fail sheets | Zero setup | No scoring rules, no history, no flakiness/regression math |
| **AgentEval Studio** | This project | **Browser-only, no key, rule-based, history + flakiness + significance** | No LLM judge, manual paste workflow (see below) |

This table is a positioning summary from the maintainer's perspective, not a
benchmark of those tools — several are excellent at what they do. The gap is
specific: a **zero-install, zero-key, private** way for a student or indie
developer to build eval discipline on their own prompts, today, in a browser.

## What is different here

1. **No-key by design.** Responses are pasted from any model/agent, so the
   tool works with free tiers, local models, and tools without APIs.
   Nothing leaves the browser (localStorage only).
2. **Transparent rules, not a black-box judge.** Every check
   (contains/regex/JSON/length/exact) is visible and debuggable. When a case
   fails, you know exactly which rule broke — a better learning loop than a
   single judge score.
3. **Flakiness as a first-class metric.** Flip-rate per case, with an
   "insufficient data" guard, borrowed from CI flaky-test detection and
   adapted to non-deterministic model output. See `docs/METHOD.md`.
4. **Honest statistics.** Regression deltas ship with a z-test *and* a
   small-sample warning, because student suites are small and raw percentage
   swings lie.
5. **Labelled mock responder.** A deterministic heuristic generator lets
   beginners learn suites/scoring/comparison before spending model calls —
   always labelled MOCK, never presented as model output.

## Honest trade-offs

- Rule-based scoring cannot judge nuance, factuality beyond rules, or tone.
  LLM judges and human review remain necessary for quality claims.
- Manual paste does not scale to hundreds of cases; API-driven frameworks
  win there. The roadmap's optional bring-your-own-key runner addresses this
  without making keys mandatory.
- Statistics are triage signals under violated assumptions (see METHOD.md),
  not experimental proof.

## Direction

The bet: eval *habits* (suites, history, regression checks, flakiness
awareness) matter more at student/indie scale than eval *infrastructure*.
AgentEval Studio optimises for forming those habits with zero friction, then
graduating to heavier tooling when scale demands it.
