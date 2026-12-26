-- AgentEval Studio — optional relational schema (SQLite / PostgreSQL).
-- Honest note: the web app stores data in browser localStorage and needs no
-- database. This schema is for teams who export runs (JSON/CSV) and want to
-- query history, regressions and flakiness in SQL. Mirrors docs/DATA-MODEL.md.
CREATE TABLE IF NOT EXISTS suites (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT DEFAULT '',
  prompt TEXT DEFAULT '', tags TEXT DEFAULT '[]',           -- JSON array
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY,
  suite_id TEXT NOT NULL REFERENCES suites(id) ON DELETE CASCADE,
  name TEXT NOT NULL, input TEXT NOT NULL, tags TEXT DEFAULT '[]',
  contains TEXT DEFAULT '[]', not_contains TEXT DEFAULT '[]', -- JSON arrays
  regex TEXT DEFAULT '', exact TEXT DEFAULT '',
  json_valid INTEGER NOT NULL DEFAULT 0, json_keys TEXT DEFAULT '[]',
  min_len INTEGER NOT NULL DEFAULT 0, max_len INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  suite_id TEXT REFERENCES suites(id) ON DELETE SET NULL,
  suite_name TEXT NOT NULL, label TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('mock','manual','compare')),
  prompt TEXT DEFAULT '', date TEXT NOT NULL,
  total INTEGER NOT NULL, passed INTEGER NOT NULL, failed INTEGER NOT NULL,
  avg_score REAL NOT NULL, pass_rate REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  case_id TEXT, case_name TEXT NOT NULL, input TEXT DEFAULT '',
  response TEXT DEFAULT '', score REAL NOT NULL, passed INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  result_id INTEGER NOT NULL REFERENCES results(id) ON DELETE CASCADE,
  rule TEXT NOT NULL, label TEXT NOT NULL,
  passed INTEGER NOT NULL, detail TEXT DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_cases_suite   ON cases(suite_id);
CREATE INDEX IF NOT EXISTS idx_runs_suite    ON runs(suite_id, date);
CREATE INDEX IF NOT EXISTS idx_results_run   ON results(run_id);
CREATE INDEX IF NOT EXISTS idx_results_case  ON results(case_name);
-- Latest pass rate per suite (regression watch) + per-case stability.
CREATE VIEW IF NOT EXISTS suite_latest AS
SELECT r.suite_name, r.pass_rate, r.date FROM runs r
WHERE r.date = (SELECT MAX(date) FROM runs WHERE suite_name = r.suite_name);
CREATE VIEW IF NOT EXISTS case_stability AS
SELECT case_name, COUNT(*) AS appearances,
       ROUND(100.0 * AVG(passed), 1) AS pass_rate,
       ROUND(AVG(score), 1) AS mean_score
FROM results GROUP BY case_name;
