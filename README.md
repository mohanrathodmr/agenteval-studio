# AgentEval Studio

[![CI](https://github.com/mohanrathodmr/agenteval-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/mohanrathodmr/agenteval-studio/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-teal.svg)](LICENSE)
[![No API key](https://img.shields.io/badge/API%20key-not%20required-cyan.svg)](#how-it-works)
[![Dependencies](https://img.shields.io/badge/required%20dependencies-0-brightgreen.svg)](#tech-stack)
[![Tests](https://img.shields.io/badge/unit%20tests-28%20passing-brightgreen.svg)](tests/evaluator.test.mjs)

**Evaluate AI prompts and agents with transparent, rule-based scoring — no API key, no backend, no LLM judge.**

AgentEval Studio is an open-source toolkit for students and developers who want
to test prompt changes properly: define test suites, score responses against
explicit rules, compare prompt v1 vs v2 on the same cases, and watch for
regressions over time. Paste real responses from any model (ChatGPT, Gemini,
Claude, a local model, your own agent), or use the built-in **mock responder**
— clearly labelled MOCK — to learn the workflow.

> **Live demo:** https://agenteval-studio-scorpion21.vercel.app/

## Screenshots

<!-- TODO(maintainer): add real screenshots after first deploy.
     Suggested: docs/screenshots/dashboard.png, run.png, compare.png, history.png -->
Dark cinematic product UI (charcoal + solid violet): full-screen hero with
the run-replay timeline as the signature visual — play or scrub through every
recorded run while the pass-rate line draws itself.

## Features

| Module | What it does |
| --- | --- |
| **Dashboard** | Suite/run counts, latest pass rate, per-suite bars, pass-rate trend chart, regression count |
| **Test Suites** | CRUD suites + cases: input prompt, contains / not-contains, regex, exact, JSON validity + required keys, length bounds, tags |
| **Run Evaluation** | Paste model responses per case, or run the labelled mock responder; per-check pass/fail detail |
| **Version Comparison** | Prompt v1 vs v2 on identical cases: pass-rate diff, per-case score diff table + chart, verdict |
| **History & Regression** | Every run saved, trend chart, filters, run detail, automatic regression alerts on score drops |
| **Flakiness & Statistics** | Per-case pass rate, flip-rate flakiness score, mean/stddev, regression z-test with honest small-sample warnings ([method](docs/METHOD.md)) |
| **Case Library** | Clone-ready sample suites: Summarization, JSON Extraction, Refusal & Safety, Coding, Support Tone |
| **Import / Export** | Full JSON backup/restore, results CSV, single-suite JSON import |
| **Settings** | Pass threshold, regression alert sensitivity, reset to sample data |

Plus: localStorage persistence, PWA manifest, responsive + accessible UI
(skip link, ARIA, focus states, keyboard), print CSS, debounced search,
zero required JS dependencies (webfonts from Google Fonts; Anime.js loads from CDN for motion only and the page works fully without it; all app logic is local).

## How it works

```mermaid
flowchart LR
    A[Define suite + cases<br/>with scoring rules] --> B{Response source}
    B -->|Paste real model output| C[Manual responses]
    B -->|Built-in heuristics| D[Mock responder<br/>labelled MOCK]
    C --> E[Rule-based scoring<br/>contains · regex · JSON · length · exact]
    D --> E
    E --> F[Per-case score + check detail]
    F --> G[Run history]
    G --> H[Regression alerts]
    A --> I[Prompt v1 vs v2 comparison]
    I --> E
```

**Scoring rules** (each rule = one check; case score = passed ÷ total):

- `contains` / `not-contains` — case-insensitive substring rules
- `regex` — pattern must match (e.g. `₹\s?\d+`)
- `exact` — trimmed exact match
- `json` — valid JSON + required keys present
- `length` — min/max character bounds

A case passes at or above your threshold (default 100% of checks).

## CLI (Python, stdlib only)

```bash
python3 cli/agenteval.py cli/example-suite.json cli/example-responses.json
python3 cli/agenteval.py suite.json responses.json --threshold 80 --fail-under 90 --json
./install.sh   # optional: installs `agenteval` into ~/.local/bin
```

## Install & usage (web app)

No build step. ES modules need HTTP(S), so serve the folder:

```bash
git clone https://github.com/mohanrathodmr/agenteval-studio.git
cd agenteval-studio
npm start          # python3 -m http.server 8000
# open http://localhost:8000
```

Or deploy the folder as-is to GitHub Pages / Vercel / Netlify.

**Typical workflow**

1. Clone a sample suite from **Case Library** (or create your own).
2. In **Run Evaluation**, paste responses from your model for each case.
3. Read the per-check failures — they tell you exactly which rule broke.
4. Change your prompt, then use **Version Comparison** on the same cases.
5. Keep runs in **History**; a regression alert warns you if a later change
   drops the pass rate.

**Run the tests**

```bash
npm test           # 28 unit tests for the scoring engine (Node's built-in runner)
npm run check      # syntax-check every JS module
```

## Tech stack

- **Web app:** vanilla HTML / CSS / JavaScript (ES modules) — no framework, no
  bundler, no required JS dependencies. Hand-rolled SVG charts, localStorage
  persistence, PWA manifest. Fonts: Space Grotesk / Instrument Serif /
  JetBrains Mono via Google Fonts.
- **Design & motion:** charcoal + solid violet system documented in
  [DESIGN.md](DESIGN.md). Original vanilla implementations of spotlight
  cards, border beam, animated headline text and a bento grid
  (`assets/css/motion.css`, `assets/js/motion.js`), animated with
  [Anime.js](https://animejs.com) (MIT, CDN) with WAAPI/CSS/static fallbacks
  and full `prefers-reduced-motion` support. Illustration "App benchmarks"
  by Katerina Limpitsouni via [unDraw](https://undraw.co) (free licence,
  recoloured to brand violet).
- **Python CLI** (`cli/agenteval.py`, stdlib only): score saved responses
  against a suite JSON from the terminal/CI, with `--fail-under` gating and
  flakiness from exported run history. Same rules as the browser evaluator.
  `./install.sh` installs it as `agenteval` in `~/.local/bin`.
- **SQL** (`sql/schema.sql`): optional SQLite/PostgreSQL schema for querying
  exported runs — the web app itself needs no database.
- **Types:** `assets/js/types.d.ts` documents every data shape for editors.
- **Docker:** `docker build -t agenteval-studio . && docker run -p 8000:8000 agenteval-studio`
- **Tests/CI:** Node's built-in runner (28 tests) + Python `unittest` for the
  CLI + schema and Docker build checks in GitHub Actions.

Project structure: see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and
[docs/DATA-MODEL.md](docs/DATA-MODEL.md) (suite/case/run schemas).
Statistics method: [docs/METHOD.md](docs/METHOD.md) · Positioning/research: [docs/RESEARCH.md](docs/RESEARCH.md).

## Limitations (honest)

- **Rule-based only.** There is no LLM judge and no model is called. Scores
  measure compliance with *your rules*, not overall answer quality, factual
  correctness beyond those rules, or tone nuance. Always read failing
  responses yourself.
- **Mock responses are not model output.** The mock responder is a small
  heuristic generator for learning the workflow and demonstrating comparison.
  Never cite mock scores as model performance.
- **Manual paste workflow.** Without API keys there is no automatic model
  calling; you paste responses (or export/import JSON). This is a deliberate
  trade-off for zero cost and full privacy.
- **Single-browser data.** State lives in localStorage; export JSON backups
  before clearing browser data. No accounts, sync, or collaboration.

## Roadmap

See [ROADMAP.md](ROADMAP.md). Ideas: optional bring-your-own-key model
runners, weighted checks, CSV case import, shareable suite links.

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).
Please keep the zero-dependency, no-CDN, honest-labelling principles.
By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Maintainer

Built and maintained by **Mohan Rathod** ([@mohanrathodmr](https://github.com/mohanrathodmr)),
final-year B.E. CSE (AI & ML) student. Issues and pull requests are welcome.

## License

[MIT](LICENSE) © 2026 Mohan Rathod
