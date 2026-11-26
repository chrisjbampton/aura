#!/usr/bin/env bash
# API smoke test: run against a running aura-server on any OS; the same checks must pass everywhere.
#   tests/smoke.sh [base-url]        default http://localhost:5100
# Uses a throwaway node-key prefix and cleans up after itself, but run it against a scratch database.
set -uo pipefail
base="${1:-http://localhost:5100}"; fail=0; run="SMK$$"
J=(-H "Content-Type: application/json")

check() { # check <name> <expected-substring> <actual>
    if [[ "$3" == *"$2"* ]]; then echo "ok   $1"; else echo "FAIL $1"; echo "     expected to contain: $2"; echo "     got: ${3:0:300}"; fail=1; fi
}
get()  { curl -s "$base$1"; }
send() { curl -s -X "$1" "$base$2" "${J[@]}" ${3:+-d "$3"}; }

check "health"            '"ok":true'                    "$(get /api/health)"
check "ui is served"      '<div id="root">'              "$(get /)"
check "spa fallback"      '<div id="root">'              "$(get /nodes/does-not-matter)"
check "settings"          '"runtime"'                    "$(get /api/settings)"
check "vocabulary seeded" '"statuses"'                   "$(get /api/vocab)"

# Bodies are built here, not inline in "$(send ...)": bash 3.2 (macOS /bin/bash) brace-expands a
# double-quoted {\"a\":...,\"b\":...} inside $( ) and calls send once per fragment.
body_p=$(printf '{"type":"story","title":"parent","key":"%s-P","status":"Active"}' "$run")
body_c=$(printf '{"type":"task","title":"child","key":"%s-C","status":"Active","parentKey":"%s-P"}' "$run" "$run")
body_p2=$(printf '{"type":"story","title":"parent","key":"%s-P"}' "$run")
check "create parent"     "\"key\":\"$run-P\""           "$(send POST /api/nodes "$body_p")"
check "create child"      "\"key\":\"$run-C\""           "$(send POST /api/nodes "$body_c")"
check "create idempotent" '"existing":true'              "$(send POST /api/nodes "$body_p2")"
check "get shows parent"  "\"parent\":\"$run-P\""        "$(get /api/nodes/$run-C)"
check "list by parent"    "$run-C"                       "$(get "/api/nodes?parent=$run-P")"
check "case-insensitive key" "\"key\":\"$run-P\""        "$(get /api/nodes/$(echo "$run-P" | tr 'A-Z' 'a-z'))"
check "bad vocab warns"   'not a known status'           "$(send PUT /api/nodes/$run-C '{"status":"Zzz","silent":true}')"
check "event is recorded" '"ok":true'                    "$(send POST /api/nodes/$run-C/events '{"text":"hello"}')"

check "done warns about open child" "open descendant"    "$(send PUT /api/nodes/$run-P '{"status":"Done","silent":true}')"
check "child untouched"   '"status":"Zzz"'               "$(get /api/nodes/$run-C)"
send PUT /api/nodes/$run-P '{"status":"Active","silent":true}' >/dev/null
check "cascade closes child" 'Also set 1 open descendant' "$(send PUT /api/nodes/$run-P '{"status":"Done","cascadeDescendants":true,"silent":true}')"
check "child is done"     '"status":"Done"'              "$(get /api/nodes/$run-C)"

check "export"            '"FormatVersion"'              "$(get /api/export)"
check "import refuses populated db" 'already has nodes' "$(curl -s -X POST "$base/api/import" "${J[@]}" --data-binary "$(get /api/export)")"
check "settings rejects relative path" 'absolute'        "$(send PUT /api/settings '{"workItemsRoot":"relative/path"}')"
check "traversal blocked" '400'                          "$(curl -s -o /dev/null -w '%{http_code}' --path-as-is "$base/api/files/workitems/x/..%2f..%2fetc%2fpasswd")"

send DELETE /api/nodes/$run-C >/dev/null; send DELETE /api/nodes/$run-P >/dev/null
check "cleanup"           'not found'                    "$(get /api/nodes/$run-P)"

[ $fail -eq 0 ] && echo "ALL PASSED" || echo "FAILURES"; exit $fail
