// Unit tests for flakiness / statistics. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mean, stddev, perCaseStats, flakyCases, suiteScoreStats, regressionSignificance } from '../assets/js/stats.js';

const run = (date, results, extra = {}) => ({
  suiteId: 's1', suiteName: 'Suite One', date,
  total: results.length,
  passed: results.filter(r => r.pass).length,
  passRate: Math.round(results.filter(r => r.pass).length / results.length * 100),
  results, ...extra
});
const res = (caseId, pass, score = pass ? 100 : 0) => ({ caseId, caseName: caseId, pass, score });

test('mean and sample stddev', () => {
  assert.equal(mean([80, 90, 100]), 90);
  assert.equal(mean([]), 0);
  assert.equal(stddev([100]), 0);
  assert.ok(Math.abs(stddev([80, 90, 100]) - 10) < 1e-9);
  assert.equal(stddev([50, 50, 50]), 0);
});

test('per-case pass rate, flips and flakiness score', () => {
  const runs = [
    run('2026-01-01', [res('a', true), res('b', true)]),
    run('2026-01-02', [res('a', false), res('b', true)]),
    run('2026-01-03', [res('a', true), res('b', true)]),
    run('2026-01-04', [res('a', false), res('b', true)])
  ];
  const [a, b] = perCaseStats(runs, 's1'); // sorted by flakiness desc
  assert.equal(a.caseId, 'a');
  assert.equal(a.appearances, 4);
  assert.equal(a.passRate, 50);
  assert.equal(a.flips, 3);
  assert.equal(a.flipRate, 1);
  assert.equal(a.flakinessScore, 100);
  assert.equal(a.classification, 'very flaky');
  assert.equal(b.flakinessScore, 0);
  assert.equal(b.classification, 'stable');
  assert.equal(b.passRate, 100);
});

test('cases seen fewer than 3 times are insufficient data, never flaky', () => {
  const runs = [run('2026-01-01', [res('a', true)]), run('2026-01-02', [res('a', false)])];
  const [a] = perCaseStats(runs);
  assert.equal(a.classification, 'insufficient data');
  assert.equal(flakyCases(runs).length, 0);
});

test('flakyCases filters by score and appearances', () => {
  const runs = [
    run('2026-01-01', [res('a', true), res('b', true)]),
    run('2026-01-02', [res('a', false), res('b', true)]),
    run('2026-01-03', [res('a', false), res('b', false)]),
    run('2026-01-04', [res('a', false), res('b', false)])
  ];
  const flaky = flakyCases(runs, 's1');
  // a: 1 flip / 3 = 33 (flaky); b: 1 flip / 3 = 33 (flaky) — both qualify
  assert.equal(flaky.length, 2);
  assert.ok(flaky.every(c => c.flakinessScore >= 25));
});

test('per-case mean/stddev of scores', () => {
  const runs = [
    run('2026-01-01', [res('a', true, 100)]),
    run('2026-01-02', [res('a', false, 50)]),
    run('2026-01-03', [res('a', true, 100)])
  ];
  const [a] = perCaseStats(runs);
  assert.equal(a.meanScore, 83.3);
  assert.ok(a.stddevScore > 28 && a.stddevScore < 29);
});

test('suiteScoreStats: mean, stddev, min/max, small-sample flag', () => {
  const mk = (date, passRate) => ({ suiteId: 's1', suiteName: 'S', date, passRate, total: 10, passed: passRate / 10, results: [] });
  const stats = suiteScoreStats([mk('2026-01-01', 80), mk('2026-01-02', 90), mk('2026-01-03', 100)], 's1');
  assert.equal(stats.runCount, 3);
  assert.equal(stats.meanPassRate, 90);
  assert.equal(stats.stddevPassRate, 10);
  assert.equal(stats.minPassRate, 80);
  assert.equal(stats.latestPassRate, 100);
  assert.equal(stats.smallSample, true);
  assert.equal(suiteScoreStats([], 'nope').runCount, 0);
});

test('regressionSignificance: large drop on big sample is significant', () => {
  const big = (date, passed, total = 100) => ({ suiteId: 's1', suiteName: 'S', date, passed, total, passRate: passed, results: [] });
  const runs = [big('2026-01-01', 90), big('2026-01-02', 88), big('2026-01-03', 91), big('2026-01-04', 89), big('2026-01-05', 90), big('2026-01-06', 60)];
  const sig = regressionSignificance(runs, 's1');
  assert.equal(sig.available, true);
  assert.equal(sig.deltaPoints, -30);
  assert.equal(sig.direction, 'drop');
  assert.equal(sig.significant, true);
  assert.equal(sig.smallSample, false);
  assert.match(sig.note, /statistically significant/);
});

test('regressionSignificance: small sample always carries the warning', () => {
  const runs = [
    run('2026-01-01', [res('a', true), res('b', true), res('c', true)]),
    run('2026-01-02', [res('a', false), res('b', false), res('c', true)])
  ];
  const sig = regressionSignificance(runs, 's1');
  assert.equal(sig.smallSample, true);
  assert.match(sig.note, /small|noise|weak signal/);
  assert.ok(sig.deltaPoints < 0);
});

test('regressionSignificance: needs at least two runs', () => {
  const sig = regressionSignificance([run('2026-01-01', [res('a', true)])], 's1');
  assert.equal(sig.available, false);
  assert.match(sig.note, /at least 2 runs/);
});

test('regressionSignificance: identical runs report no change', () => {
  const runs = [run('2026-01-01', [res('a', true)]), run('2026-01-02', [res('a', true)])];
  const sig = regressionSignificance(runs, 's1');
  assert.equal(sig.deltaPoints, 0);
  assert.equal(sig.z, 0);
  assert.match(sig.note, /No pass-rate change/);
});
