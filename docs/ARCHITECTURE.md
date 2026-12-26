# Architecture — AgentEval Studio

AgentEval Studio is a dependency-free static web app. There is no backend, no
build step, no CDN and no API key. All state lives in the browser
(`localStorage`, key `agenteval_studio_v1`).

## Module map

| File | Responsibility | DOM? |
| --- | --- | --- |
| `index.html` | Semantic shell: sidebar modules, views, forms, ARIA landmarks | — |
| `assets/css/styles.css` | Design tokens, layout, components, responsive + print CSS | — |
| `assets/js/app.js` | UI wiring: navigation, rendering, forms, import/export | Yes |
| `assets/js/evaluator.js` | **Pure scoring engine** + mock responder + regression detection | No |
| `assets/js/store.js` | Sample library, seed state, localStorage load/save | localStorage only |
| `assets/js/stats.js` | **Pure statistics**: flakiness (flip rate), mean/stddev, regression z-test | No |
| `assets/js/charts.js` | Hand-rolled bar rows + SVG pass-rate trend | No (returns strings) |
| `assets/js/utils.js` | Escaping, ids, debounce, CSV/download helpers | Minimal |
| `tests/*.test.mjs` | Node unit tests (scoring engine + statistics) | No |

The scoring engine is deliberately pure and framework-free so it can be unit
tested in Node (`npm test`) and reused outside the UI.

## Data flow

```mermaid
flowchart LR
    U[User] --> UI[app.js UI]
    UI -->|suites / cases| S[(localStorage state)]
    UI -->|responses: manual paste or mock| E[evaluator.js scoreCase]
    M[mockRespond - labelled mock] --> E
    E -->|per-case checks + score| R[Run record]
    R --> S
    S --> D[Dashboard / History / Regression alerts]
    S --> X[Export JSON / CSV]
```

## Scoring model

Each test case carries zero or more rules. Every rule produces one check:

- `contains` / `not-contains` — case-insensitive substring rules (one check each)
- `regex` — pattern must match (invalid patterns fail safely with a message)
- `exact` — trimmed equality
- `json` — response parses as JSON (fenced blocks accepted) + one check per required key
- `length` — min/max character bounds

Case score = passed checks / total checks × 100. A case passes when its score
is at or above the configured threshold (default 100%). Suite pass rate =
passed cases / total cases. A regression alert fires when a suite's latest
pass rate drops at least the configured points below its previous run.

This is rule-compliance measurement, **not** an LLM judge and not a measure of
overall answer quality. See README "Limitations".

## Mock responder

`mockRespond(case, prompt)` is a deterministic heuristic generator (JSON
extraction guesses, first-sentence summaries, small code snippets, refusal
when the prompt asks for it). Prompt wording such as "JSON only", "short" or
"never reveal" changes its output so prompt-version comparison can demonstrate
score movement. It is labelled **MOCK** everywhere in the UI and must never be
presented as real model output.

## Accessibility

Skip link, landmark regions, labelled form controls, `aria-live` toasts and
result summaries, visible focus rings, keyboard-operable navigation (buttons),
Escape closes the mobile menu, `prefers-reduced-motion` support, print CSS.

## Deployment

Any static host works (GitHub Pages, Vercel, Netlify). ES modules require
serving over HTTP(S) — opening `index.html` via `file://` will block module
imports in some browsers. Use `npm start` locally.
