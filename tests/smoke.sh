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
# Guides built into the server from the plugin (plugin/guides.json): listed in order, each readable, unknown ones 404.
check "guides are listed"     '"slug":"building-a-team","title":"Building an agent team for a project"' "$(get /api/guides)"
check "every listed guide is embedded" '"team-process"' "$(get /api/guides)"
check "a guide is served"     '## 2. Where each kind of knowledge goes' "$(get /api/guides/building-a-team)"
check "guide titles lose code marks" '"title":"The project profile: .aura/project.json"' "$(get /api/guides/team-profile)"
check "unknown guide"         "No guide 'nope'" "$(get /api/guides/nope)"
check "guides page is served" '<div id="root">' "$(get /guides/building-a-team)"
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
check "import refuses populated db" 'already has nodes' "$(get /api/export | curl -s -X POST "$base/api/import" "${J[@]}" --data-binary @-)"
check "settings rejects relative path" 'absolute'        "$(send PUT /api/settings '{"workItemsRoot":"relative/path"}')"
check "traversal blocked" '400'                          "$(curl -s -o /dev/null -w '%{http_code}' --path-as-is "$base/api/files/workitems/x/..%2f..%2fetc%2fpasswd")"

# Work views: tree flags, and the agent context on the list.
body_a=$(printf '{"type":"agent","title":"agent","key":"%s-A","status":"InProgress","parentKey":"%s-C"}' "$run" "$run")
body_e=$(printf '{"text":"working on it","author":"%s-A"}' "$run")
body_l=$(printf '{"type":"doc","title":"%s note","url":"http://example.invalid/%s","kind":"design-note"}' "$run" "$run")
check "create agent"      "\"key\":\"$run-A\""           "$(send POST /api/nodes "$body_a")"
send POST /api/nodes/$run-C/events "$body_e" >/dev/null
check "add artifact"      '"linked":true'                "$(send POST /api/nodes/$run-C/links "$body_l")"
# An artifact made by hand must give its location as url: the UI cannot open one under 'path'.
body_p=$(printf '{"type":"doc","title":"p","key":"%s-DP","properties":{"kind":"review-page","path":"C:/x/review.html"}}' "$run")
check "artifact with path refused" "'url' property, not 'path'" "$(send POST /api/nodes "$body_p")"
send POST /api/nodes "$(printf '{"type":"doc","title":"p","key":"%s-DP","properties":{"kind":"review-page"}}' "$run")" >/dev/null
check "artifact update with path refused" "not 'path'"   "$(send PUT /api/nodes/$run-DP '{"properties":{"path":"C:/x/review.html"}}')"
check "artifact update with url accepted" '"ok":true'    "$(send PUT /api/nodes/$run-DP '{"properties":{"url":"C:/x/review.html"},"silent":true}')"
send DELETE /api/nodes/$run-DP >/dev/null
# A node with no status follows its owner: hidden with a closed parent, or with only closed nodes linking to it.
send POST /api/nodes "$(printf '{"type":"task","title":"done owner","key":"%s-DO","status":"Done"}' "$run")"  >/dev/null
send POST /api/nodes "$(printf '{"type":"doc","title":"child doc","key":"%s-DC","parentKey":"%s-DO","properties":{"url":"C:/x/c.md"}}' "$run" "$run")" >/dev/null
send POST /api/nodes/$run-DO/links "$(printf '{"type":"link","title":"%s linked shot","url":"C:/x/%s.png","kind":"screenshot"}' "$run" "$run")" >/dev/null
open_list=$(get "/api/nodes?q=$run-D&limit=1000"); all_list=$(get "/api/nodes?q=$run&includeClosed=true&limit=1000")
[[ "$open_list" == *"$run-DC"* ]] && { echo "FAIL doc under a closed parent is hidden"; fail=1; } || echo "ok   doc under a closed parent is hidden"
[[ "$(get "/api/nodes?q=$run%20linked&limit=1000")" == *'"count":0'* ]] && echo "ok   link only from closed nodes is hidden" || { echo "FAIL link only from closed nodes is hidden"; fail=1; }
check "closed owner's doc shown with closed" "$run-DC"   "$all_list"
check "ancestors kept for open work" '"ancestorOnly":true' "$(send POST /api/nodes "$(printf '{"type":"story","title":"open","key":"%s-DS","status":"Parked","parentKey":"%s-DO"}' "$run" "$run")" >/dev/null; get "/api/nodes?q=$run-DS&keepAncestors=true")"
shot=$(get "/api/nodes?q=$run%20linked&includeClosed=true" | sed -n 's/.*"key":"\([^"]*\)".*/\1/p')
for k in DS DC DO; do send DELETE "/api/nodes/$run-$k" >/dev/null; done; send DELETE "/api/nodes/$shot" >/dev/null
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

# Effective context: each ancestor's, broadest first, then the node's own; nodes without one are skipped.
make() { send POST /api/nodes "$1" >/dev/null; }
make "$(printf '{"type":"project","title":"top","key":"%s-X1","properties":{"context":"ctx-top"}}' "$run")"
make "$(printf '{"type":"epic","title":"silent","key":"%s-X2","parentKey":"%s-X1"}' "$run" "$run")"
make "$(printf '{"type":"story","title":"mid","key":"%s-X3","parentKey":"%s-X2","properties":{"context":"ctx-mid"}}' "$run" "$run")"
make "$(printf '{"type":"task","title":"leaf","key":"%s-X4","parentKey":"%s-X3","properties":{"context":"ctx-own"}}' "$run" "$run")"
context=$(get "/api/nodes/$run-X4/context")
document="Where two levels disagree, the nearer one wins: an item over its epic, an epic over its scope.\\n\\n## Context from project $run-X1: top\n\nctx-top\n\n## Context from story $run-X3: mid\n\nctx-mid\n\n## Context from task $run-X4: leaf\n\nctx-own"
check "context is inherited in order and labelled" "\"markdown\":\"$document\"" "$context"
size=$(printf '%b' "$document" | wc -c | tr -d ' ')
check "context size"            "\"totalChars\":$size"      "$context"
check "context of unknown node" 'not found'                  "$(get /api/nodes/$run-NOPE/context)"
send POST /api/nodes/$run-X3/events "$(printf '{"text":"from the leaf","author":"%s-x4"}' "$run")" >/dev/null
check "authored events, on any node" "\"nodeKey\":\"$run-X3\"" "$(get /api/nodes/$run-X4/authored)"
# Inputs: context-input targets of the node and everything above it, broadest first, each once.
make "$(printf '{"type":"doc","title":"spec","key":"%s-D1","properties":{"url":"/tmp/spec.md","kind":"design-note"}}' "$run")"
make "$(printf '{"type":"doc","title":"plan","key":"%s-D2","properties":{"url":"https://x.test/plan","kind":"report"}}' "$run")"
input() { send POST "/api/nodes/$run-$1/edges" "$(printf '{"type":"context-input","target":"%s-%s"}' "$run" "$2")"; }
check "input added"                 '"ok":true'                 "$(input X4 D2)"
input X4 D1 >/dev/null; input X1 D1 >/dev/null
check "input should be an artifact" 'meant to point at'         "$(input X4 X3)"
send DELETE "/api/nodes/$run-X4/edges?type=context-input&target=$run-X3" >/dev/null
inputs=$(get "/api/nodes/$run-X4/context")
check "inputs build up, broadest first, each once" "\"inputs\":[{\"key\":\"$run-D1\",\"title\":\"spec\",\"kind\":\"design-note\",\"target\":\"/tmp/spec.md\",\"from\":{\"key\":\"$run-X1\",\"type\":\"project\",\"title\":\"top\"}},{\"key\":\"$run-D2\"" "$inputs"
listed="## Inputs\\n\\n- $run-D1: spec (design-note): /tmp/spec.md (from project $run-X1)\\n- $run-D2: plan (report): https://x.test/plan (from task $run-X4)"
check "inputs follow the sections"  "ctx-own\\n\\n$listed\""  "$inputs"

# The MCP tool, when told where the built server is: MCP_DLL=path/to/Aura.Mcp.dll tests/smoke.sh ...
if [ -n "${MCP_DLL:-}" ]; then
    reply=$( { printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"smoke","version":"1"}}}' \
                 '{"jsonrpc":"2.0","method":"notifications/initialized"}' \
                 "$(printf '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_context","arguments":{"key":"%s-X4"}}}' "$run")" \
                 '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"list_guides","arguments":{}}}' \
                 '{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"get_guide","arguments":{"slug":"building-a-team"}}}'
               sleep 6; } | dotnet "$MCP_DLL" --url "$base" 2>/dev/null )
    check "mcp get_context returns the document" "$document" "$reply"
    check "mcp get_context lists the inputs" "$listed" "$reply"
    check "mcp list_guides"  'team-profile' "$reply"
    check "mcp get_guide"    'Where each kind of knowledge goes' "$reply"
fi
for k in X4 X3 X2 X1 D1 D2; do send DELETE "/api/nodes/$run-$k" >/dev/null; done

# Team profile: a scope's resolved team gives a role its instruction files and the step its brief; contextFor is
# guidance for one role only. Instructions are listed, never copied.
body_t1=$(cat <<'EOF' | sed "s/RUN/$run/g"
{"type":"agentic-workstream","title":"scope","key":"RUN-T1","properties":{"contextFor":{"developer":"dev-scope"},
 "profile":{"project":"P","repo":"/r","commit":"abc123","roles":{
   "developer":{"instructions":[{"path":"/p/_agent.md","from":"plugin","what":"conventions"},{"path":"/p/developer.md","from":"plugin","what":"developer method"}]},
   "reviewer":{"instructions":[{"path":"/p/reviewer.md"}]}},
  "outlines":{"k":{"steps":[{"id":"stories","title":"Stories","brief":"Keep it small.","instructions":[{"path":"/r/steps/stories.md","from":"project"}]}]}}}}}
EOF
)
make "$body_t1"
make "$(printf '{"type":"epic","title":"stories","key":"%s-T2","parentKey":"%s-T1","properties":{"step":"stories","outline":"k","role":"developer"}}' "$run" "$run")"
make "$(printf '{"type":"story","title":"s1","key":"%s-T3","parentKey":"%s-T2","properties":{"context":"ctx-s1","contextFor":{"reviewer":"rev-only"}}}' "$run" "$run")"
dev=$(get "/api/nodes/$run-T3/context")
check "role comes from the step"      '"role":"developer","step":"stories"'                                  "$dev"
check "role and step instructions"    '## Instructions for the developer\n\n'                                "$dev"
check "instructions listed in order"  '1. /p/_agent.md (conventions, plugin)\n2. /p/developer.md (developer method, plugin)\n3. /r/steps/stories.md (project)' "$dev"
check "step brief"                    '## Step: Stories\n\nKeep it small.'                                    "$dev"
check "role guidance from the scope"  "## Context for the developer from agentic-workstream $run-T1: scope\n\ndev-scope" "$dev"
check "project facts"                 '## Project\n\n- project: P\n- repo: /r\n- profile read at commit: abc123' "$dev"
check "roles on offer"                '"roles":["developer","reviewer"]'                                     "$dev"
[[ "$dev" == *rev-only* ]] && { echo "FAIL other role's guidance is left out"; fail=1; } || echo "ok   other role's guidance is left out"
rev=$(get "/api/nodes/$run-T3/context?role=reviewer")
check "asked role wins over the step's" '1. /p/reviewer.md\n2. /r/steps/stories.md (project)'                 "$rev"
check "role guidance on the item"     "## Context for the reviewer from story $run-T3: s1\n\nrev-only"         "$rev"
[[ "$rev" == *dev-scope* ]] && { echo "FAIL developer guidance is left out for the reviewer"; fail=1; } || echo "ok   developer guidance is left out for the reviewer"
check "guidance alone counts to the size" "\"totalChars\":$(printf '%b' "Where two levels disagree, the nearer one wins: an item over its epic, an epic over its scope.\n\n## Context from story $run-T3: s1\n\nctx-s1\n\n## Context for the reviewer from story $run-T3: s1\n\nrev-only" | wc -c | tr -d ' ')" "$rev"
check "no profile, no instructions"   '"instructions":[]'                                                    "$(get "/api/nodes/$run-T1/context?role=nobody")"
for k in T3 T2 T1; do send DELETE "/api/nodes/$run-$k" >/dev/null; done

# Answering what waits on the person.
make "$(printf '{"type":"task","title":"gate","key":"%s-G1","status":"Waiting","tags":"gate,User"}' "$run")"
make "$(printf '{"type":"task","title":"ask","key":"%s-Q1","status":"Waiting","tags":"user","properties":{"options":["a","b"],"recommended":"a"}}' "$run")"
make "$(printf '{"type":"task","title":"agent gate","key":"%s-G2","status":"Waiting","tags":"gate"}' "$run")"
make "$(printf '{"type":"task","title":"agent ask","key":"%s-Q2","status":"Waiting"}' "$run")"
check "agent gate cannot be answered" "tagged 'user'"  "$(send POST /api/nodes/$run-G2/answer '{"decision":"approved"}' | sed 's/\\u0027/'"'"'/g')"
check "untagged question cannot be answered" "tagged 'user'" "$(send POST /api/nodes/$run-Q2/answer '{"answer":"b"}' | sed 's/\\u0027/'"'"'/g')"
check "changes need a note"    'Say what should change'   "$(send POST /api/nodes/$run-G1/answer '{"decision":"changes"}')"
send POST /api/nodes/$run-G1/answer '{"decision":"changes","note":"smaller"}' >/dev/null
gate=$(get /api/nodes/$run-G1)
check "changes leave the gate open" '"status":"InProgress"' "$gate"
check "answer event recorded"  '"kind":"answer"'          "$gate"
send POST /api/nodes/$run-G1/answer '{"decision":"approved"}' >/dev/null
gate=$(get /api/nodes/$run-G1)
check "approval closes the gate" '"status":"Done"'        "$gate"
check "decision recorded"      '"decision":"approved"'    "$gate"
check "closed cannot be answered" 'is already Done'       "$(send POST /api/nodes/$run-G1/answer '{"decision":"approved"}')"
send POST /api/nodes/$run-Q1/answer '{"answer":"b"}' >/dev/null
check "question answered"      '"answer":"b"'             "$(get /api/nodes/$run-Q1)"

# Resume: only ever a dry run here, so that nothing is launched; the refusals are what matter.
dry() { send POST /api/nodes/$1/resume '{"dryRun":true}'; }
session=11111111-2222-3333-4444-555555555555
repo=$(mktemp -d); repo=$(if command -v cygpath >/dev/null; then cygpath -m "$repo"; else echo "$repo"; fi)
scope() { make "$(printf '{"type":"agentic-workstream","title":"r","key":"%s-%s","properties":{"orchestratorSession":"%s","repo":"%s"}}' "$run" "$1" "$2" "$3")"; }
scope O1 "$session" "$repo"; scope O2 'x; calc' "$repo"; scope O3 "$session" 'relative/dir'; scope O4 "$session" "$repo/missing"
check "resume builds a command"  "claude --resume '$session'" "$(dry $run-O1 | sed 's/\\u0027/'"'"'/g')"
check "resume launches nothing"  '"launched":false'           "$(dry $run-O1)"
check "refuses a bad session id" 'is not a session id'        "$(dry $run-O2)"
check "refuses a relative repo"  'not an existing folder'     "$(dry $run-O3)"
check "refuses a missing repo"   'not an existing folder'     "$(dry $run-O4)"
check "refuses to launch bad values" '400'                    "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$base/api/nodes/$run-O2/resume" "${J[@]}" -d '{"dryRun":false}')"
scope "O5';x" "$session" "$repo"
check "refuses a key with shell syntax" 'not allowed in a command' "$(dry "$run-O5%27%3Bx")"
check "resume refuses a non-JSON body" '415'              "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$base/api/nodes/$run-O1/resume" -H "Content-Type: text/plain" -d '{}')"
check "resume needs a scope"     'can be resumed'             "$(dry $run-Q1)"
check "template cannot quote a value" 'no quotes' "$(send PUT /api/settings '{"resumeCommand":"claude --resume \"{session}\""}' | sed 's/Do not put quotes around/no quotes/')"
check "template needs the session" 'must contain'             "$(send PUT /api/settings '{"resumeCommand":"claude"}')"
for k in G1 G2 Q1 Q2 O1 O2 O3 O4 "O5%27%3Bx"; do send DELETE "/api/nodes/$run-$k" >/dev/null; done

# Recency: closed nodes can be listed for a while, and ancestors kept around a match.
make "$(printf '{"type":"story","title":"old","key":"%s-T1"}' "$run")"
sleep 2; since=$(date -u +%Y-%m-%dT%H:%M:%SZ); sleep 1
make "$(printf '{"type":"task","title":"new","key":"%s-T2","parentKey":"%s-T1"}' "$run" "$run")"
make "$(printf '{"type":"task","title":"shut","key":"%s-T3","status":"Done"}' "$run")"
recent=$(get "/api/nodes?q=$run-T&updatedSince=$since")
[[ "$recent" == *"$run-T2"* && "$recent" != *'"title":"old"'* ]] && echo "ok   updatedSince narrows" || { echo "FAIL updatedSince narrows"; fail=1; }
check "ancestors are kept and marked" '"ancestorOnly":true'  "$(get "/api/nodes?q=$run-T2&updatedSince=$since&keepAncestors=true")"
check "recently closed is listed"     "$run-T3"              "$(get "/api/nodes?q=$run-T&closedSince=$since")"
[[ "$(get "/api/nodes?q=$run-T&closedSince=2999-01-01T00:00:00Z")" != *"$run-T3"* ]] && echo "ok   older closed stays hidden" || { echo "FAIL older closed stays hidden"; fail=1; }
send POST /api/nodes/$run-T1/events '{"text":"ping"}' >/dev/null
check "a newer event counts as an update" '"title":"old"'    "$(get "/api/nodes?q=$run-T&updatedSince=$since")"
for k in T2 T1 T3; do send DELETE "/api/nodes/$run-$k" >/dev/null; done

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
# HTML reports are served only by their own endpoint, sandboxed.
printf '<!doctype html><title>r</title><p>report body</p>' > "$tmp/allowed/report.html"; cp "$tmp/allowed/report.html" "$tmp/outside/"
head -c 11000000 /dev/zero > "$tmp/allowed/big.html"; head -c 52500000 /dev/zero > "$tmp/allowed/toobig.htm"
html() { curl -s -w ' %{http_code}' -G "$base/api/preview/html" --data-urlencode "path=$1"; }
headers=$(curl -s -D - -o /dev/null -G "$base/api/preview/html" --data-urlencode "path=$root/report.html" | tr -d '\r')
check "html served"                  'report body</p> 200'   "$(html "$root/report.html")"
check "html is sandboxed"            'Content-Security-Policy: sandbox allow-scripts allow-popups allow-downloads;' "$headers"
check "html can contact nothing"     "connect-src 'none'"    "$headers"
check "html is never same origin"    'absent'                "$(echo "$headers" | grep -q allow-same-origin || echo absent)"
check "html nosniff"                 'nosniff'               "$headers"
check "html sends no referrer"       'Referrer-Policy: no-referrer' "$headers"
check "plain preview refuses html"   '415'                   "$(preview "$root/report.html")"
check "html endpoint refuses others" '415'                   "$(html "$root/note.md")"
check "html may be over 10 MB"       '200'                   "$(curl -s -o /dev/null -w '%{http_code}' -G "$base/api/preview/html" --data-urlencode "path=$root/big.html")"
check "html over 50 MB refused"      '413'                   "$(html "$root/toobig.htm")"
check "html outside root refused"    '403'                   "$(html "$out/report.html")"
check "html traversal refused"       '400'                   "$(html "$root/../outside/report.html")"
send PUT /api/settings "{\"previewRoots\":${previous:-[]}}" >/dev/null
rm -rf "$tmp"

# The docs folder serves HTML under the same headers.
previousDocs=$(get /api/settings | sed -n 's/.*"workItemsRoot":"\([^"]*\)".*/\1/p')
docs=$(mktemp -d); mkdir "$docs/$run-doc"; printf '<!doctype html><p>docs report</p>' > "$docs/$run-doc/report.html"; printf 'x' > "$docs/$run-doc/data.bin"
send PUT /api/settings "$(printf '{"workItemsRoot":"%s"}' "$(native "$docs")")" >/dev/null
served() { curl -s -D - "$base/api/files/workitems/$run-doc/$1" | tr -d '\r'; }
page=$(served report.html)
check "docs html served"             'docs report'           "$page"
check "docs html is sandboxed"       'Content-Security-Policy: sandbox allow-scripts allow-popups allow-downloads;' "$page"
check "docs html can contact nothing" "connect-src 'none'"   "$page"
check "docs html is never same origin" 'absent'              "$(echo "$page" | grep -q allow-same-origin || echo absent)"
check "docs html sends no referrer"  'Referrer-Policy: no-referrer' "$page"
check "docs files are not sniffed"   'nosniff'               "$(served data.bin)"
send PUT /api/settings "$(printf '{"workItemsRoot":"%s"}' "$previousDocs")" >/dev/null
rm -rf "$docs"

# Usage from telemetry: an OTLP logs export is stored, attributed by agent id and by session id, and rolled up.
# Costs are binary fractions so that the sums print exactly.
make "$(printf '{"type":"agentic-workstream","title":"usage run","key":"%s-U","properties":{"sessionIds":["sess-%s"]}}' "$run" "$run")"
make "$(printf '{"type":"story","title":"usage story","key":"%s-US","parentKey":"%s-U"}' "$run" "$run")"
make "$(printf '{"type":"agent","title":"dev","key":"%s-UA","status":"Done","parentKey":"%s-US","properties":{"agentId":"ag-%s","role":"developer","startedAt":"2026-01-01T10:00:00Z","endedAt":"2026-01-01T10:10:00Z"}}' "$run" "$run" "$run")"

attr() { printf '{"key":"%s","value":{"%s":%s}}' "$1" "$2" "$3"; }
record() { # record <event> <request-id> <session> <agent-id or ''> <cost> <input> <output> <cache-read> <cache-creation> <ms>
    local a
    a="$(attr event.name stringValue "\"$1\""),$(attr session.id stringValue "\"$3\""),$(attr request_id stringValue "\"$2\"")"
    a="$a,$(attr model stringValue '"model-x"'),$(attr cost_usd doubleValue "$5"),$(attr input_tokens intValue "\"$6\""),$(attr output_tokens intValue "$7")"
    a="$a,$(attr cache_read_tokens intValue "\"$8\""),$(attr cache_creation_tokens stringValue "\"$9\""),$(attr duration_ms intValue "\"${10}\"")"
    [[ -n "$4" ]] && a="$a,$(attr agent_id stringValue "\"$4\"")"
    local id
    for id in user.email user.id user.account_uuid organization.id; do a="$a,$(attr "$id" stringValue "\"pii-$run\"")"; done
    printf '{"timeUnixNano":"1767261600000000000","body":{"stringValue":"claude_code.%s"},"attributes":[%s]}' "$1" "$a"
}
records="$(record api_request "$run-1" "sess-$run" "" 0.5 10 20 30 40 1000)"
records="$records,$(record api_request "$run-2" "sess-$run" "ag-$run" 0.25 1 2 3 4 500)"
records="$records,$(record api_request "$run-3" "sess-$run" "helper-$run" 0.125 1 1 1 1 100)"
records="$records,$(record api_request "$run-4" "other-$run" "" 0.0625 1 1 1 1 100)"
records="$records,$(record tool_result "$run-5" "sess-$run" "" 8 9 9 9 9 9)"
records="$records,42,$(printf '{"attributes":[%s]}' "$(attr event.name stringValue '"api_request"')")"
logs=$(printf '{"resourceLogs":[{"resource":{},"scopeLogs":[{"scope":{"name":"com.anthropic.claude_code.events"},"logRecords":[%s]}]}]}' "$records")

check "logs accepted"             '{}'                    "$(send POST /v1/logs "$logs")"
check "logs resent"               '{}'                    "$(send POST /v1/logs "$logs")"
check "logs refuse protobuf"      '415'                   "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$base/v1/logs" -H 'Content-Type: application/x-protobuf' -d x)"
check "logs refuse bad json"      '400'                   "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$base/v1/logs" "${J[@]}" -d '{oops')"
usage=$(get "/api/nodes/$run-U/usage")
check "usage totals, resend ignored" '"totals":{"requests":3,"costUsd":0.875,"inputTokens":12,"outputTokens":23,"cacheReadTokens":34,"cacheCreationTokens":45,"apiDurationMs":1600}' "$usage"
check "usage orchestrator by session" '"orchestrator":{"requests":1,"costUsd":0.5,' "$usage"
check "usage unrecorded subagent" '"unrecordedAgents":{"requests":1,"costUsd":0.125,' "$usage"
check "usage agent by agent id"   '"role":"developer","status":"Done","models":["model-x"],"wallClockMs":600000,"usage":{"requests":1,"costUsd":0.25,' "$usage"
check "usage by role and model"   '{"role":"orchestrator","model":"model-x","usage":{"requests":1,"costUsd":0.5,' "$usage"
check "usage by child"            "\"key\":\"$run-US\",\"type\":\"story\",\"title\":\"usage story\",\"agentWallClockMs\":600000,\"usage\":{\"requests\":1,\"costUsd\":0.25," "$usage"
check "usage unattributed"        '"unattributed":{"requests":' "$usage"
# No API returns the raw attributes, so look in the database files. The request id shows the search can find things.
db=$(get /api/settings | sed -n 's/.*"databasePath":"\([^"]*\)".*/\1/p' | sed 's|\\\\|/|g')
if [[ -f "$db" ]]; then
    check "attributes are stored"      'yes' "$(grep -aq "\"request_id\":\"$run-1\"" "$db" "$db-wal" 2>/dev/null && echo yes)"
    check "identifiers are not stored" 'absent' "$(grep -aq "pii-$run" "$db" "$db-wal" 2>/dev/null || echo absent)"
else
    echo "skip identifiers are not stored (the database is not on this machine)"
fi
check "usage of a subtree"        '"totals":{"requests":1,"costUsd":0.25,' "$(get "/api/nodes/$run-US/usage")"
# A run that began after the unclaimed request does not report it.
make "$(printf '{"type":"agentic-workstream","title":"later run","key":"%s-UL"}' "$run")"
check "unattributed only in the run's period" '"unattributed":{"requests":0,' "$(get "/api/nodes/$run-UL/usage")"

# The same batch arriving several times at once: every post succeeds and each request is counted once.
make "$(printf '{"type":"agentic-workstream","title":"concurrent","key":"%s-UC","properties":{"sessionId":"conc-%s"}}' "$run" "$run")"
codes=""
for round in 1 2 3; do
    many="$(record api_request "$run-c$round-1" "conc-$run" "" 0.5 1 1 1 1 1)"
    for i in 2 3 4 5 6 7 8 9 10; do many="$many,$(record api_request "$run-c$round-$i" "conc-$run" "" 0.5 1 1 1 1 1)"; done
    printf '{"resourceLogs":[{"scopeLogs":[{"logRecords":[%s]}]}]}' "$many" > "smoke-logs-$run.json"
    out=$(for i in 1 2 3 4 5 6 7 8; do
        curl -s -o /dev/null -w '%{http_code} ' -X POST "$base/v1/logs" "${J[@]}" --data-binary "@smoke-logs-$run.json" & done; wait)
    codes="$codes$out"
done
rm -f "smoke-logs-$run.json"
check "concurrent resends all succeed" 'none failed'     "$([[ "$codes" == *200* && -z "${codes//200 /}" ]] && echo none failed || echo "$codes")"
check "concurrent resends counted once" '"totals":{"requests":30,' "$(get "/api/nodes/$run-UC/usage")"
for k in UL UC; do send DELETE "/api/nodes/$run-$k" >/dev/null; done

for k in UA US U; do send DELETE "/api/nodes/$run-$k" >/dev/null; done

ref=$(get "/api/nodes?type=doc&q=$run&includeClosed=true" | sed -n 's/.*"key":"\([^"]*\)".*/\1/p')
send DELETE /api/nodes/$ref >/dev/null; send DELETE /api/nodes/$run-A >/dev/null
send DELETE /api/nodes/$run-C >/dev/null; send DELETE /api/nodes/$run-P >/dev/null
check "cleanup"           'not found'                    "$(get /api/nodes/$run-P)"

[ $fail -eq 0 ] && echo "ALL PASSED" || echo "FAILURES"; exit $fail
