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
check "agent type seeded" '"value":"agent"'              "$(get /api/vocab?kind=type)"
check "agentic type seeded" '"value":"agentic-workstream"' "$(get /api/vocab?kind=type)"
check "art type seeded"   '"value":"art"'                "$(get /api/vocab?kind=type)"
check "Proposed seeded open" '"value":"Proposed","closed":false' "$(get /api/vocab?kind=status)"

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

# Work views: tree flags, and the agent context on the list.
body_a=$(printf '{"type":"agent","title":"agent","key":"%s-A","status":"InProgress","parentKey":"%s-C"}' "$run" "$run")
body_e=$(printf '{"text":"working on it","author":"%s-A"}' "$run")
body_l=$(printf '{"type":"doc","title":"%s note","url":"http://example.invalid/%s","kind":"design-note"}' "$run" "$run")
check "create agent"      "\"key\":\"$run-A\""           "$(send POST /api/nodes "$body_a")"
send POST /api/nodes/$run-C/events "$body_e" >/dev/null
check "add artifact"      '"linked":true'                "$(send POST /api/nodes/$run-C/links "$body_l")"
tree=$(get "/api/nodes/$run-P/tree?includeClosed=true&full=true&edges=true&lastEvent=true")
check "tree edges carry artifact kind" '"kind":"design-note"' "$tree"
check "tree has last event" '"lastEvent":{'              "$tree"
check "tree has authored event" '"authoredEvent":{'      "$(get "/api/nodes/$run-P/tree?includeClosed=true&authoredEvent=true")"
check "tree default is unchanged" '"children":[{"id"'    "$(get "/api/nodes/$run-P/tree?includeClosed=true")"
[[ "$(get "/api/nodes/$run-P/tree?includeClosed=true")" == *'"edges"'* ]] && { echo "FAIL tree default has no edges"; fail=1; }
agents=$(get "/api/nodes?type=agent&status=InProgress&ancestors=true&authoredEvent=true")
check "agent ancestors"   "\"ancestors\":[{\"key\":\"$run-C\"" "$agents"
check "agent authored event" '"text":"working on it"'    "$agents"

# An agentic workstream is an agent's scope, even with a plain workstream nearer to it.
body_s=$(printf '{"type":"agentic-workstream","title":"run","key":"%s-R"}' "$run")
body_w=$(printf '{"type":"workstream","title":"inner","key":"%s-W","parentKey":"%s-R"}' "$run" "$run")
body_g=$(printf '{"type":"agent","title":"scoped","key":"%s-G","status":"InProgress","parentKey":"%s-W"}' "$run" "$run")
for body in "$body_s" "$body_w" "$body_g"; do send POST /api/nodes "$body" >/dev/null; done
check "agent scope is the agentic workstream" "\"key\":\"$run-R\",\"type\":\"agentic-workstream\"" "$(get "/api/nodes?type=agent&status=InProgress&ancestors=true")"
for k in G W R; do send DELETE "/api/nodes/$run-$k" >/dev/null; done

# Document preview: only files under an allowed root are served.
tmp=$(mktemp -d); mkdir "$tmp/allowed" "$tmp/outside"
printf '# Preview me\n' > "$tmp/allowed/note.md"; printf 'secret\n' > "$tmp/outside/secret.md"
printf 'x' > "$tmp/allowed/run.exe"; head -c 11000000 /dev/zero > "$tmp/allowed/huge.png"
native() { if command -v cygpath >/dev/null; then cygpath -m "$1"; else echo "$1"; fi; }
root=$(native "$tmp/allowed"); out=$(native "$tmp/outside")
previous=$(get /api/settings | sed -n 's/.*"previewRoots":\(\[[^]]*\]\).*/\1/p')
body_r=$(printf '{"previewRoots":["%s"]}' "$root")
preview() { curl -s -w ' %{http_code}' -G "$base/api/preview" --data-urlencode "path=$1"; }
check "preview root saved" 'allowed'                     "$(send PUT /api/settings "$body_r")"
check "preview serves markdown" '# Preview me'           "$(preview "$root/note.md")"
check "preview refuses traversal" '400'                  "$(preview "$root/../outside/secret.md")"
check "preview refuses outside root" '403'               "$(preview "$out/secret.md")"
check "preview refuses relative path" '400'              "$(preview "note.md")"
check "preview refuses other types" '415'                "$(preview "$root/run.exe")"
check "preview refuses large files" '413'                "$(preview "$root/huge.png")"
check "preview missing file" '404'                       "$(preview "$root/nope.md")"
send PUT /api/settings "{\"previewRoots\":${previous:-[]}}" >/dev/null
rm -rf "$tmp"

ref=$(get "/api/nodes?type=doc&q=$run&includeClosed=true" | sed -n 's/.*"key":"\([^"]*\)".*/\1/p')
send DELETE /api/nodes/$ref >/dev/null; send DELETE /api/nodes/$run-A >/dev/null
send DELETE /api/nodes/$run-C >/dev/null; send DELETE /api/nodes/$run-P >/dev/null
check "cleanup"           'not found'                    "$(get /api/nodes/$run-P)"

[ $fail -eq 0 ] && echo "ALL PASSED" || echo "FAILURES"; exit $fail
