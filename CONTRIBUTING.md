# Contributing to AgentEval Studio

Thanks for your interest! This project stays small on purpose.

## Principles (please keep them)

1. **Zero dependencies, zero CDN.** Vanilla HTML/CSS/JS ES modules only.
2. **Honest labelling.** Mock output is always labelled MOCK. No LLM-judge or
   model-quality claims the code cannot back up.
3. **Pure scoring engine.** `assets/js/evaluator.js` must stay DOM-free and
   unit-testable in Node.
4. **Accessibility.** Labelled controls, focus states, keyboard support.

## Getting started

```bash
git clone https://github.com/mohanrathodmr/agenteval-studio.git
cd agenteval-studio
npm start        # serve at http://localhost:8000
npm test         # unit tests must pass
npm run check    # syntax check
```

## Making changes

- Open an issue first for new features or scoring rules.
- Add or update unit tests in `tests/` for any evaluator change.
- Keep PRs focused; describe what changed and how you tested it.
- Match the existing code style (2-space indent, semicolons, small modules).

## Reporting bugs

Use the bug report template. Include browser, steps to reproduce, and the
suite/case JSON if scoring looks wrong (remove anything private first).
