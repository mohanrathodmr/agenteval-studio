#!/usr/bin/env bash
# Install the AgentEval CLI as `agenteval` in ~/.local/bin (no sudo, no deps).
set -euo pipefail
command -v python3 >/dev/null || { echo "python3 is required (3.9+)"; exit 1; }
SRC="$(cd "$(dirname "$0")" && pwd)/cli/agenteval.py"
DEST="${AGENTEVAL_BIN:-$HOME/.local/bin}"
mkdir -p "$DEST"
install -m 0755 "$SRC" "$DEST/agenteval"
echo "Installed: $DEST/agenteval"
case ":$PATH:" in *":$DEST:"*) ;; *) echo "Add $DEST to your PATH to run: agenteval --help";; esac
"$DEST/agenteval" --help >/dev/null && echo "Smoke test OK — try: agenteval cli/example-suite.json cli/example-responses.json"
