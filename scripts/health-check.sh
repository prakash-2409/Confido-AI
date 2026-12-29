#!/bin/bash

# Career AI SaaS - Health Check Script
# Usage: ./scripts/health-check.sh
#
# Defaults match the root docker-compose.yml: frontend is published on
# host port 3001 (container 3000), backend on 5000, and the ML service
# serves its health response at / (not /health) on 8000. Override any
# endpoint with BACKEND_HEALTH_URL, ML_HEALTH_URL or FRONTEND_URL.
# Every check is attempted even if an earlier one fails; the script
# exits non-zero if any required check fails.
# Validate without a running stack: bash scripts/test-health-check.sh

# Deliberately no `set -e`: a failed check must not hide later checks.
set -u

BACKEND_HEALTH_URL="${BACKEND_HEALTH_URL:-http://localhost:5000/health}"
ML_HEALTH_URL="${ML_HEALTH_URL:-http://localhost:8000/}"
FRONTEND_URL="${FRONTEND_URL:-http://localhost:3001}"

failures=0

echo "🔍 Career AI SaaS - Health Check"
echo "================================="
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
NC='\033[0m'

check_service() {
    local name=$1
    local url=$2
    local response

    response=$(curl -s -o /dev/null -w "%{http_code}" "$url" 2>/dev/null || true)
    [ -n "$response" ] || response="000"

    if [ "$response" = "200" ]; then
        echo -e "  ${GREEN}✓${NC} $name: UP (HTTP $response)"
        return 0
    else
        echo -e "  ${RED}✗${NC} $name: DOWN (HTTP $response)"
        return 1
    fi
}

check_container() {
    local name=$1
    local container=$2

    if docker ps --format '{{.Names}}' 2>/dev/null | grep -q "^${container}$"; then
        echo -e "  ${GREEN}✓${NC} $name container: Running"
        return 0
    else
        echo -e "  ${RED}✗${NC} $name container: Not running"
        return 1
    fi
}

record() {
    # record <command...>: run it, count a failure, keep going.
    "$@" || failures=$((failures + 1))
}

# Check containers
echo "📦 Containers:"
record check_container "MongoDB" "career-ai-mongodb"
record check_container "ML Service" "career-ai-ml"
record check_container "Backend" "career-ai-backend"
record check_container "Frontend" "career-ai-frontend"
echo ""

# Check HTTP endpoints
echo "🌐 HTTP Endpoints:"
record check_service "Backend API" "$BACKEND_HEALTH_URL"
record check_service "ML Service" "$ML_HEALTH_URL"
record check_service "Frontend" "$FRONTEND_URL"
echo ""

# Check MongoDB connection
echo "🗄️  Database:"
if docker exec career-ai-mongodb mongosh --eval "db.adminCommand('ping')" --quiet 2>/dev/null | grep -q "ok"; then
    echo -e "  ${GREEN}✓${NC} MongoDB: Connected"
else
    echo -e "  ${RED}✗${NC} MongoDB: Not connected"
    failures=$((failures + 1))
fi
echo ""

# Memory usage (informational only, never fails the run)
echo "💾 Resource Usage:"
docker stats --no-stream --format "  {{.Name}}: {{.CPUPerc}} CPU, {{.MemUsage}}" 2>/dev/null | grep career-ai || echo "  Unable to get stats"
echo ""

echo "================================="
if [ "$failures" -gt 0 ]; then
    echo "Health check failed: $failures check(s) failed"
    exit 1
fi
echo "Health check complete"
