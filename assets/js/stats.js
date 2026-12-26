// Statistics — pure functions over run history. No DOM, unit-testable.
// Honest scope: descriptive statistics + a simple two-proportion z-test.
// Small samples get explicit warnings; nothing here proves causality.

export function mean(values) {
  const v = values.map(Number).filter(Number.isFinite);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0;
}

/** Sample standard deviation (n-1). Returns 0 for fewer than 2 values. */
export function stddev(values) {
  const v = values.map(Number).filter(Number.isFinite);
  if (v.length < 2) return 0;
  const m = mean(v);
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1));
}

const byDate = runs => [...runs].sort((a, b) => new Date(a.date) - new Date(b.date));

/**
 * Per-case stability across runs (optionally one suite).
 * flipRate = pass/fail transitions / (appearances - 1)
 * flakinessScore = flipRate as 0-100. A case that alternates every run = 100.
 * Cases seen fewer than 3 times are "insufficient data", never labelled flaky.
 */
export function perCaseStats(runs, suiteId = null) {
  const map = new Map();
  for (const run of byDate(runs)) {
    if (suiteId && run.suiteId !== suiteId) continue;
    for (const r of run.results || []) {
      const key = `${run.suiteId}:${r.caseId || r.caseName}`;
      if (!map.has(key)) {
        map.set(key, {
          suiteId: run.suiteId, suiteName: run.suiteName,
          caseId: r.caseId, caseName: r.caseName,
          outcomes: [], scores: []
        });
      }
      const entry = map.get(key);
      entry.outcomes.push(Boolean(r.pass));
      entry.scores.push(Number(r.score) || 0);
    }
  }
  return [...map.values()].map(e => {
    const n = e.outcomes.length;
    const passes = e.outcomes.filter(Boolean).length;
    let flips = 0;
    for (let i = 1; i < n; i++) if (e.outcomes[i] !== e.outcomes[i - 1]) flips++;
    const flipRate = n > 1 ? flips / (n - 1) : 0;
    const flakinessScore = Math.round(flipRate * 100);
    const classification = n < 3 ? 'insufficient data'
      : flakinessScore >= 50 ? 'very flaky'
      : flakinessScore >= 25 ? 'flaky'
      : flakinessScore > 0 ? 'mostly stable'
      : 'stable';
    return {
      suiteId: e.suiteId, suiteName: e.suiteName, caseId: e.caseId, caseName: e.caseName,
      appearances: n, passes, fails: n - passes,
      passRate: n ? Math.round((passes / n) * 100) : 0,
      meanScore: Math.round(mean(e.scores) * 10) / 10,
      stddevScore: Math.round(stddev(e.scores) * 10) / 10,
      flips, flipRate: Math.round(flipRate * 1000) / 1000,
      flakinessScore, classification,
      lastOutcome: n ? (e.outcomes[n - 1] ? 'pass' : 'fail') : '—'
    };
  }).sort((a, b) => b.flakinessScore - a.flakinessScore || b.appearances - a.appearances);
}

export function flakyCases(runs, suiteId = null, minAppearances = 3) {
  return perCaseStats(runs, suiteId).filter(c => c.appearances >= minAppearances && c.flakinessScore >= 25);
}

/** Suite-level score distribution across its runs. */
export function suiteScoreStats(runs, suiteId) {
  const list = byDate(runs.filter(r => r.suiteId === suiteId));
  const rates = list.map(r => Number(r.passRate) || 0);
  return {
    suiteId,
    suiteName: list.length ? list[list.length - 1].suiteName : '',
    runCount: list.length,
    meanPassRate: Math.round(mean(rates) * 10) / 10,
    stddevPassRate: Math.round(stddev(rates) * 10) / 10,
    minPassRate: rates.length ? Math.min(...rates) : 0,
    maxPassRate: rates.length ? Math.max(...rates) : 0,
    latestPassRate: rates.length ? rates[rates.length - 1] : 0,
    smallSample: list.length < 5
  };
}

/**
 * Compare latest run vs previous run of a suite with a two-proportion z-test
 * on case pass counts. This is a rough signal only: cases are not independent
 * coin flips, prompts change between runs, and small suites make z unstable.
 * The returned `note` always states the sample-size caveat when relevant.
 */
export function regressionSignificance(runs, suiteId) {
  const list = byDate(runs.filter(r => r.suiteId === suiteId));
  if (list.length < 2) {
    return {
      available: false, suiteId, runCount: list.length,
      note: 'Need at least 2 runs of this suite to compare. Run the evaluation again after a prompt change.'
    };
  }
  const prev = list[list.length - 2];
  const latest = list[list.length - 1];
  const n1 = prev.total || 0, n2 = latest.total || 0;
  const p1 = n1 ? (prev.passed || 0) / n1 : 0;
  const p2 = n2 ? (latest.passed || 0) / n2 : 0;
  const deltaPoints = Math.round((p2 - p1) * 1000) / 10;
  const pooled = (n1 + n2) ? ((prev.passed || 0) + (latest.passed || 0)) / (n1 + n2) : 0;
  const se = Math.sqrt(pooled * (1 - pooled) * ((n1 ? 1 / n1 : 0) + (n2 ? 1 / n2 : 0)));
  const z = se > 0 ? Math.round(((p2 - p1) / se) * 100) / 100 : 0;
  const significant = Math.abs(z) >= 1.96;
  const smallSample = Math.min(n1, n2) < 30 || list.length < 5;
  const direction = deltaPoints < 0 ? 'drop' : deltaPoints > 0 ? 'improvement' : 'no change';
  let note;
  if (deltaPoints === 0) {
    note = 'No pass-rate change between the last two runs.';
  } else if (significant && !smallSample) {
    note = `The ${Math.abs(deltaPoints)}-point ${direction} is statistically significant at the 5% level (|z| = ${Math.abs(z)} ≥ 1.96). Still read the failing cases — significance is not a root cause.`;
  } else if (significant && smallSample) {
    note = `|z| = ${Math.abs(z)} crosses 1.96, but the sample is small (${n1} vs ${n2} cases, ${list.length} runs), so treat this ${direction} as a weak signal, not proof. Add more cases or repeat runs before deciding.`;
  } else {
    note = `The ${Math.abs(deltaPoints)}-point ${direction} is not statistically significant (|z| = ${Math.abs(z)} < 1.96)${smallSample ? `, and the sample is small (${n1} vs ${n2} cases)` : ''}. It could be noise — check flaky cases below before reacting.`;
  }
  return {
    available: true, suiteId, suiteName: latest.suiteName, runCount: list.length,
    prevPassRate: prev.passRate, latestPassRate: latest.passRate,
    prevCases: n1, latestCases: n2, deltaPoints, z, significant, smallSample, direction, note
  };
}
