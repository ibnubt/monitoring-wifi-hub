#!/bin/bash
# Klik dua kali untuk membuka dashboard demo.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if curl -s -o /dev/null --max-time 1 http://localhost:5182/login; then open http://localhost:5182; exit 0; fi
[ -d node_modules ] || npm install || exit 1
[ -d build ] || npm run build || exit 1
(for i in $(seq 1 60); do curl -s -o /dev/null --max-time 1 http://localhost:5182/login && { open http://localhost:5182; break; }; sleep 0.5; done) &
node scripts/demo.mjs
