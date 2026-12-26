# Security Policy

## Supported versions

Only the latest release on the `main` branch is supported.

## Reporting a vulnerability

Please do not open a public issue for security problems. Contact the
maintainer privately via GitHub (@mohanrathodmr) with steps to reproduce.

## Security notes for this project

- AgentEval Studio is a static, client-only app: no server, no accounts, no
  API keys, no analytics. All data stays in your browser's localStorage.
- Imported JSON is parsed and rendered with HTML escaping; never paste
  untrusted suite JSON containing private data into shared screenshots.
- Regex rules are user-supplied and run locally; a pathological pattern can
  slow your own tab. This is accepted for a local tool.
- If you fork this and add API-key model runners, never commit keys and never
  ship keys in client-side code for public deployments.
