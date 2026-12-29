#!/bin/bash
# Reproducible check for health-check.sh without Docker or a live stack:
# stub curl/docker on PATH, make the backend fail, and assert the later
# checks still run, the compose-correct URLs are used, and exit is 1.
set -u
cd "$(dirname "$0")/.." || exit 1
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin"
cat > "$tmp/bin/curl" <<'STUB'
#!/bin/bash
url="${@: -1}"
echo "$url" >> "$HEALTH_TEST_LOG"
case "$url" in
  *5000*) echo 000; exit 7 ;;
  *) echo 200 ;;
esac
STUB
cat > "$tmp/bin/docker" <<'STUB'
#!/bin/bash
case "$1" in
  ps) printf '%s\n' career-ai-mongodb career-ai-ml career-ai-backend career-ai-frontend ;;
  exec) echo '{ ok: 1 }' ;;
  stats) echo 'career-ai-backend: 1% CPU, 10MiB' ;;
esac
STUB
chmod +x "$tmp/bin/curl" "$tmp/bin/docker"
export HEALTH_TEST_LOG="$tmp/urls.log"
output="$(PATH="$tmp/bin:$PATH" bash scripts/health-check.sh 2>&1)"
status=$?
echo "$output"
[ "$status" -eq 1 ] || { echo "FAIL: expected exit 1, got $status"; exit 1; }
grep -qx 'http://localhost:5000/health' "$HEALTH_TEST_LOG" || { echo "FAIL: backend URL"; exit 1; }
grep -qx 'http://localhost:8000/' "$HEALTH_TEST_LOG" || { echo "FAIL: ML URL must be / not /health"; exit 1; }
grep -qx 'http://localhost:3001' "$HEALTH_TEST_LOG" || { echo "FAIL: frontend URL must be host port 3001"; exit 1; }
case "$output" in *"Frontend: UP"*) ;; *) echo "FAIL: later checks did not run after backend failure"; exit 1;; esac
echo "PASS: all checks attempted, correct URLs, non-zero exit on failure"
