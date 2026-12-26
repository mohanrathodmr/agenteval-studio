# Method — Flakiness & Statistical Regression

AgentEval Studio's statistics answer one practical question: **"Did my prompt
change actually help, or is this noise / a flaky case?"** Everything is
descriptive statistics plus one simple significance test, computed locally in
`assets/js/stats.js` (pure functions, unit-tested in `tests/stats.test.mjs`).

## Per-case stability

For each test case, across all runs of its suite (oldest → newest):

| Metric | Definition |
| --- | --- |
| Appearances | Runs in which the case was scored |
| Pass rate | passes ÷ appearances × 100 |
| Mean score ± stddev | Mean and sample standard deviation (n−1) of the case's 0–100 scores |
| Flips | Number of pass↔fail transitions between consecutive runs |
| Flip rate | flips ÷ (appearances − 1) |
| **Flakiness score** | flip rate × 100 (0 = never flips, 100 = alternates every run) |

Classification: `stable` (0), `mostly stable` (1–24), `flaky` (25–49),
`very flaky` (≥50). Cases seen **fewer than 3 times** are always labelled
`insufficient data` — with 2 runs every disagreement looks like 100% flakiness,
which would be a lie by statistic.

### Worked example

Case outcomes over 4 runs: `pass, fail, pass, fail`
→ flips = 3, flip rate = 3/3 = 1.0, **flakiness = 100 (very flaky)**, pass rate 50%.

Case outcomes: `pass, pass, fail, fail`
→ flips = 1, flip rate = 0.33, **flakiness = 33 (flaky)** — more likely a real
change at run 3 than random alternation. The flip *pattern* matters, which is
why the UI also shows pass rate and last outcome.

A flaky case usually means one of: a borderline prompt (model output varies),
an ambiguous test case, or a rule that is stricter than the real requirement
(e.g. exact wording). It is a prompt to read responses, not to delete the case.

## Suite score distribution

Across a suite's runs: mean pass rate, sample stddev, min–max range, latest.
High stddev with a flat mean = instability; low stddev with a falling latest
value = a cleaner regression signal. Fewer than 5 runs is flagged
**small sample** in the UI.

## Regression significance (two-proportion z-test)

Latest run vs previous run of the same suite, on case pass counts:

```
p1 = passed1/total1,  p2 = passed2/total2
pooled p = (passed1 + passed2) / (total1 + total2)
SE = sqrt( p(1-p) × (1/total1 + 1/total2) )
z  = (p2 − p1) / SE
```

`|z| ≥ 1.96` ≈ significant at the 5% level **if** assumptions held. They only
roughly hold here, so the UI note always adds context:

- **Small-sample warning** when either run has < 30 cases or the suite has
  < 5 runs: the result is called a weak signal, never proof.
- Non-significant changes are explicitly called possible noise, with a
  pointer to check flaky cases first.

### Worked example

Previous run 90/100 passed, latest 60/100: delta = −30 points,
pooled p = 0.75, SE ≈ 0.061, z ≈ −4.90 → significant, and with 100 cases per
run the sample warning does not apply.

Same percentages on a tiny suite, 3/3 → 1/3: delta = −66.7 points but
z ≈ −1.73 → **not significant**, small sample. The dramatic percentage is
exactly why raw deltas mislead on student-sized suites.

## Limitations (read this)

1. **Cases are not independent coin flips.** The same prompt change affects
   all cases; the z-test treats them as independent, so p-values are
   optimistic. Use z as a triage signal, not a verdict.
2. **Runs are not controlled experiments.** Model version, temperature and
   pasted-response selection vary between manual runs. Statistics cannot
   separate prompt effect from those confounders.
3. **Small samples dominate real usage.** Most personal suites have 3–20
   cases. At that size, prefer: more cases, repeated runs, and reading
   failures over any single number.
4. **Flakiness needs repetition.** One run per prompt version cannot measure
   stability. Re-run the same version 3+ times (manual paste from repeated
   model calls) before calling a case flaky.
5. **Rule scores ≠ quality.** All statistics inherit the limits of
   rule-based scoring (see README). A stable 100% can still be a bad answer
   that satisfies weak rules.

## References for further reading

- Two-proportion z-test — standard introductory statistics treatment.
- "Flaky tests" literature from software testing (flip-rate style metrics
  are adapted from CI flakiness detection) — applied here to prompt evals,
  where output non-determinism makes flakiness a first-class concern.
