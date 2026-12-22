#!/usr/bin/env bash
# End-to-end test of the plugin's hook command: sample Claude Code hook JSON in, node changes out.
#   tests/hook.sh <path-to-aura-mcp> [base-url]        default http://localhost:5100
# Leaves a few HK* nodes behind, so run it against a scratch database.
set -uo pipefail
mcp="$1"; base="${2:-http://localhost:5100}"; fail=0; run="HK$$"

check() { # check <name> <expected-substring> <actual>
    if [[ "$3" == *"$2"* ]]; then echo "ok   $1"; else echo "FAIL $1"; echo "     expected to contain: $2"; echo "     got: ${3:0:400}"; fail=1; fi
}
get()  { curl -s "$base/api/nodes/$1"; }
make() { curl -s -X POST "$base/api/nodes" -H 'Content-Type: application/json' -d "$(printf '{"type":"task","title":"hook test","key":"%s","status":"%s","tags":"%s"}' "$1" "$2" "${3:-}")" >/dev/null; }
# hook <event> <work item> <agent node> [tool_response json] [url]; prints "<exit code>:<output>"
hook() {
    local response="" out
    [ -n "${4:-}" ] && response=",\"tool_response\":$4"
    out=$(printf '{"session_id":"s","cwd":".","permission_mode":"default","hook_event_name":"%s","tool_name":"Agent","tool_use_id":"toolu_1","tool_input":{"description":"Build the thing","subagent_type":"developer","prompt":"Do it.\\nAura work item: %s\\nAura agent node: %s\\n"}%s}' \
        "$1" "$2" "$3" "$response" | "$mcp" hook --url "${5:-$base}" 2>&1)
    echo "$?:$out"
}

make "$run-W" Pending; make "$run-A" Pending; make "$run-DONE" Done

check "pre exits 0, silent"      "0:"                        "$(hook PreToolUse "$run-W" "$run-A")"
check "work item started"        '"status":"InProgress"'     "$(get "$run-W")"
check "start note recorded"      'Started developer agent: Build the thing' "$(get "$run-W")"
check "agent node started"       '"status":"InProgress"'     "$(get "$run-A")"

hook PostToolUse "$run-W" "$run-A" '{"status":"completed","agentId":"a-foreground","content":[]}' >/dev/null
check "foreground agent id"      '"agentId":"a-foreground"'  "$(get "$run-A")"
hook PostToolUse "$run-W" "$run-A" '{"status":"async_launched","agentId":"a-background","outputFile":"x"}' >/dev/null
check "background agent id"      '"agentId":"a-background"'  "$(get "$run-A")"

hook PreToolUse "$run-DONE" "$run-NOPE" >/dev/null
check "done work is not reopened" '"status":"Done"'          "$(get "$run-DONE")"
check "missing node not created" 'not found'                 "$(get "$run-NOPE")"

make "$run-PROP" Proposed; make "$run-ASK" Waiting user; make "$run-ESC" Escalated user
hook PreToolUse "$run-PROP" "$run-ASK" >/dev/null; hook PreToolUse "$run-ESC" "$run-NOPE" >/dev/null
check "proposed left for triage"   '"status":"Proposed"'     "$(get "$run-PROP")"
check "person's question kept"     '"status":"Waiting"'      "$(get "$run-ASK")"
check "person's escalation kept"   '"status":"Escalated"'    "$(get "$run-ESC")"

check "server down exits 0"      "0:"                        "$(hook PreToolUse "$run-W" "$run-A" "" http://localhost:1)"
check "bad input exits 0"        "0:"                        "$(out=$(echo 'not json' | "$mcp" hook 2>&1); echo "$?:$out")"
exit $fail
