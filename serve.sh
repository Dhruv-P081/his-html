#!/bin/sh
# Run the FRD v1.3 prototype (Login, Home page and Administration) on a local web server.
# Usage: ./serve.sh            -> http://localhost:8765/
#        ./serve.sh 9000       -> http://localhost:9000/
PORT="${1:-8765}"
cd "$(dirname "$0")" || exit 1
echo "Tibbi Orbit FRD v1.3 prototype: http://localhost:$PORT/login.html  (Ctrl+C to stop)"
exec python3 -m http.server "$PORT"
