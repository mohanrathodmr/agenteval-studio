# Changelog

All notable changes to AgentEval Studio are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/); versioning is SemVer.

## [Unreleased]

### Added
- Design/motion layer: DESIGN.md design system; Anime.js (CDN, MIT) spring
  headline word-reveal, staggered scroll reveals with WAAPI/CSS/static
  fallbacks; original spotlight cards, border beam and bento grid
  (`assets/css/motion.css`, `assets/js/motion.js`); unDraw "App benchmarks"
  illustration (free licence, recoloured, credited); reduced-motion support
- Flakiness & statistical regression: per-case pass rate, flip-rate
  flakiness score, suite mean/stddev, two-proportion z-test with
  small-sample warnings (`assets/js/stats.js`, docs/METHOD.md)
- docs/RESEARCH.md — eval pain points, existing-tools gap, positioning
- 10 statistics unit tests (28 total)

## [1.0.0] - 2026-12-26

### Added
- Dashboard with suite/run KPIs, per-suite pass-rate bars, trend chart
- Test Suites CRUD with rule-based cases (contains, not-contains, regex,
  exact, JSON validity + keys, length bounds, tags)
- Run Evaluation: manual response paste + clearly labelled mock responder
- Prompt Version Comparison (v1 vs v2) with diff table, chart and verdict
- Run History with filters, run detail, and regression alerts
- Case Library: Summarization, JSON Extraction, Refusal & Safety, Coding,
  Support Tone sample suites
- Import/Export: full JSON, results CSV, single-suite JSON import
- Settings: pass threshold, regression sensitivity, demo reset
- Modular ES-module architecture, 18 Node unit tests, GitHub Actions CI,
  architecture + data-model docs, PWA manifest, print CSS
