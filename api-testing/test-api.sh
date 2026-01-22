#!/bin/bash

# ═══════════════════════════════════════════════════════════════════════════
# 🌐 Live Code Execution API - Interactive Test Script
# ═══════════════════════════════════════════════════════════════════════════
#
# 🚀 QUICK START:
#   bash api-testing/test-api.sh
#
# 💡 OPTIONS:
#   bash api-testing/test-api.sh python
#   bash api-testing/test-api.sh javascript  
#   bash api-testing/test-api.sh java
#
# ═══════════════════════════════════════════════════════════════════════════

set -e  # Exit on error

BASE_URL="${API_URL:-http://localhost:3000}"
LANGUAGE="${1:-python}"

# 🎨 Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

# 📝 Helper functions
info() { echo -e "${BLUE}ℹ${NC} $1"; }
success() { echo -e "${GREEN}✓${NC} $1"; }
error() { echo -e "${RED}✗${NC} $1"; exit 1; }
step() { echo -e "\n${CYAN}${BOLD}▶${NC} $1${NC}"; }
result() { echo -e "${YELLOW}  ◉${NC} $1"; }

# Check dependencies
if ! command -v jq &> /dev/null; then
    error "jq is required. Install: brew install jq (Mac) or apt-get install jq (Linux)"
fi

if ! command -v curl &> /dev/null; then
    error "curl is required"
fi

# 📝 Code samples
case "$LANGUAGE" in
  python)
    CODE='print("Hello from Python!")\nfor i in range(5):\n    print(f"Count: {i}")'
    ;;
  javascript)
    CODE='console.log("Hello from JavaScript!");\nfor (let i = 0; i < 5; i++) {\n    console.log(`Count: ${i}`);\n}'
    ;;
  java)
    CODE='public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello from Java!");\n        for (int i = 0; i < 5; i++) {\n            System.out.println("Count: " + i);\n        }\n    }\n}'
    ;;
  *)
    error "Unsupported language: $LANGUAGE. Use: python, javascript, or java"
    ;;
esac

clear
echo ""
echo "══════════════════════════════════════════════════════════════"
echo "  🧪 Live Code Execution API - Automated Test"
echo "══════════════════════════════════════════════════════════════"
echo ""
info "Base URL: $BASE_URL"
info "Language: $LANGUAGE"
echo ""

# ══════════════════════════════════════════════════════════════════════════
# ① HEALTH CHECK
# ══════════════════════════════════════════════════════════════════════════

step "① Checking API health..."

HEALTH=$(curl -s "$BASE_URL/health" || error "Cannot connect to API")
STATUS=$(echo "$HEALTH" | jq -r '.status')

if [ "$STATUS" != "OK" ]; then
    error "API is not healthy"
fi

success "API is healthy"

# ══════════════════════════════════════════════════════════════════════════
# ② CREATE SESSION
# ══════════════════════════════════════════════════════════════════════════

step "② Creating code session..."

CREATE_RESPONSE=$(curl -s -X POST "$BASE_URL/api/code-sessions" \
  -H "Content-Type: application/json" \
  -d "{\"language\":\"$LANGUAGE\",\"source_code\":\"$CODE\"}" \
  || error "Failed to create session")

SESSION_ID=$(echo "$CREATE_RESPONSE" | jq -r '.session_id')
SESSION_STATUS=$(echo "$CREATE_RESPONSE" | jq -r '.status')

if [ "$SESSION_ID" == "null" ]; then
    error "Failed to create session: $(echo "$CREATE_RESPONSE" | jq)"
fi

success "Session created"
result "Session ID: $SESSION_ID"
result "Status: $SESSION_STATUS"

# ══════════════════════════════════════════════════════════════════════════
# ③ AUTOSAVE CODE
# ══════════════════════════════════════════════════════════════════════════

step "③ Autosaving code changes..."

UPDATED_CODE="${CODE}\nprint('Updated!')"
AUTOSAVE_RESPONSE=$(curl -s -X PATCH "$BASE_URL/api/code-sessions/$SESSION_ID" \
  -H "Content-Type: application/json" \
  -d "{\"language\":\"$LANGUAGE\",\"source_code\":\"$UPDATED_CODE\"}" \
  || error "Failed to autosave")

success "Code autosaved"

# ══════════════════════════════════════════════════════════════════════════
# ④ EXECUTE CODE
# ══════════════════════════════════════════════════════════════════════════

step "④ Executing code (async)..."

EXEC_START=$(date +%s%3N)
EXEC_RESPONSE=$(curl -s -X POST "$BASE_URL/api/code-sessions/$SESSION_ID/run" \
  || error "Failed to execute")
EXEC_END=$(date +%s%3N)
EXEC_TIME=$((EXEC_END - EXEC_START))

EXECUTION_ID=$(echo "$EXEC_RESPONSE" | jq -r '.execution_id')
EXEC_STATUS=$(echo "$EXEC_RESPONSE" | jq -r '.status')

if [ "$EXECUTION_ID" == "null" ]; then
    error "Failed to execute: $(echo "$EXEC_RESPONSE" | jq)"
fi

success "Execution queued in ${EXEC_TIME}ms"
result "Execution ID: $EXECUTION_ID"
result "Status: $EXEC_STATUS"

if [ $EXEC_TIME -ge 500 ]; then
    echo -e "${YELLOW}  ⚠️  Warning: Response took ${EXEC_TIME}ms (should be < 500ms)${NC}"
else
    success "Non-blocking confirmed (< 500ms)"
fi

# ══════════════════════════════════════════════════════════════════════════
# ⑤ POLL FOR RESULT
# ══════════════════════════════════════════════════════════════════════════

step "⑤ Polling for execution result..."

MAX_ATTEMPTS=30
ATTEMPT=0
FINAL_STATUS=""

while [ $ATTEMPT -lt $MAX_ATTEMPTS ]; do
    ATTEMPT=$((ATTEMPT + 1))
    
    RESULT=$(curl -s "$BASE_URL/api/executions/$EXECUTION_ID")
    FINAL_STATUS=$(echo "$RESULT" | jq -r '.status')
    
    printf "\r${CYAN}  →${NC} Polling... (attempt %d/%d) Status: ${YELLOW}%s${NC}   " \
        "$ATTEMPT" "$MAX_ATTEMPTS" "$FINAL_STATUS"
    
    if [ "$FINAL_STATUS" == "COMPLETED" ] || [ "$FINAL_STATUS" == "FAILED" ] || [ "$FINAL_STATUS" == "TIMEOUT" ]; then
        echo ""
        break
    fi
    
    sleep 1
done

if [ $ATTEMPT -ge $MAX_ATTEMPTS ]; then
    error "Polling timeout"
fi

success "Execution completed in ${ATTEMPT}s"

# ══════════════════════════════════════════════════════════════════════════
# 📊 DISPLAY RESULTS
# ══════════════════════════════════════════════════════════════════════════

echo ""
echo "══════════════════════════════════════════════════════════════"
echo "  📊 EXECUTION RESULTS"
echo "══════════════════════════════════════════════════════════════"
echo ""

STDOUT=$(echo "$RESULT" | jq -r '.stdout')
STDERR=$(echo "$RESULT" | jq -r '.stderr')
EXEC_TIME_MS=$(echo "$RESULT" | jq -r '.execution_time_ms')

result "Execution ID: $EXECUTION_ID"
result "Status: $FINAL_STATUS"
result "Execution Time: ${EXEC_TIME_MS}ms"
result "Total Polling Time: ${ATTEMPT}s"
echo ""

if [ "$FINAL_STATUS" == "COMPLETED" ]; then
    echo -e "${GREEN}${BOLD}STDOUT:${NC}"
    echo "──────────────────────────────────────────────────────────────"
    echo -e "$STDOUT"
    echo "──────────────────────────────────────────────────────────────"
    echo ""
    
    if [ "$STDERR" != "null" ] && [ -n "$STDERR" ]; then
        echo -e "${RED}${BOLD}STDERR:${NC}"
        echo "──────────────────────────────────────────────────────────────"
        echo -e "$STDERR"
        echo "──────────────────────────────────────────────────────────────"
        echo ""
    fi
    
    success "Test completed successfully!"
else
    error "Execution failed with status: $FINAL_STATUS"
fi

# ══════════════════════════════════════════════════════════════════════════
# 📝 SUMMARY
# ══════════════════════════════════════════════════════════════════════════

echo ""
echo "══════════════════════════════════════════════════════════════"
echo "  📝 TEST SUMMARY"
echo "══════════════════════════════════════════════════════════════"
printf "Language:         %s\n" "$LANGUAGE"
printf "Session ID:       %s\n" "$SESSION_ID"
printf "Execution ID:     %s\n" "$EXECUTION_ID"
printf "Queue Time:       %dms\n" "$EXEC_TIME"
printf "Execution Time:   %sms\n" "$EXEC_TIME_MS"
printf "Polling Time:     %ds\n" "$ATTEMPT"
echo "══════════════════════════════════════════════════════════════"
echo ""

success "All tests passed! 🎉"
echo ""
