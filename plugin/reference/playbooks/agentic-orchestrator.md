# Orchestrating an agentic workstream

For the session that runs an `agentic-workstream`: it plans, starts agents, and passes work between them and the person.
**The project's own process wins over this playbook** (step 2). `<KEY>` is the scope, `<API>` the Aura server
(`http://localhost:5100` unless configured otherwise). Not yet proven in practice.

## 1. Claim the scope
`update_node(<KEY>, properties=…)` with `orchestrator` (a display name), `orchestratorSession` (your session id), `repo`
(the full path of the folder this session runs in) and `orchestratorSeenAt` (now, ISO 8601 UTC). The session id is the
name of your transcript file, `~/.claude/projects/<folder>/<session id>.jsonl`; if unsure which file is yours, take the
newest one that mentions `<KEY>`. Also add it to `sessionIds` (send the whole array, earlier ids included), which is
never cleared: it is what your token usage is counted by.

**Keep the heartbeat:** refresh `orchestratorSeenAt` at least every 5 minutes while you work. After 10 minutes the web UI
reports the orchestrator as not running and offers to start another.

## 2. Read the rules
`properties.process` (a process document) if set, and the repository's `CLAUDE.md`. Then `get_context(<KEY>)`.

## 3. Pick up what has happened
- **Answers:** items with `properties.answeredAt` newer than the scope's previous `orchestratorSeenAt` (each has an
  `answer` event). Put what was decided into `context` on the work it affects. An approved gate or answered question is
  already Done; a gate with `decision: "changes"` is open: give the note to whoever reworks it, and set it `Waiting`
  again (keeping its `user` tag) when the rework is ready.
- **A gate that passed:** link the stage's approved outputs as `context-input` on the next stage's work, and put the
  person's decision in its `context`.
- **Proposed** items: accept (`Pending`), drop (`Done`, with a note why) or ask the person.
- **Agent nodes** whose agent is no longer running: set `Done` or `Failed` with `result` and `endedAt`.

Do this before refreshing the heartbeat, which marks the answers as picked up.

## 4. Continue the plan
Take what is ready (`get_tree(<KEY>)`: Pending, nothing open in `blocked-by`), give each agent its work item key and its
own agent node key, and record it as the conventions describe. Create the agent node, then put these two lines, each on its
own line, in **every** brief (helpers' briefs too), so the plugin's hooks mark both started and record the agent's id:

```
Aura work item: <KEY>
Aura agent node: <KEY>
```

A brief also tells the agent to read `get_context(<item>)` at
the start and at each milestone, to comment as itself, and never to write `context`. When the agent is to produce
something for the person (a review page, design note, report), the brief names the call that registers it on the item:
`add_link(<item>, "doc", <title>, url=<http(s) address or full file path>, kind=<review-page|design-note|report|…>)`.
Not `create_node` plus `link_nodes`: the location must be in `url`, and the person sees the artifact beside the question
only when it is linked from the item they answer.

**Needing the person:** tag the item `user` and set it `Waiting` with `properties.waitingOn` (the question), and
`options` and `recommended` where you can. Without the `user` tag they are never shown it. Carry on with everything that
does not depend on it. **An approval comes with a page to review:** before an item is set `Waiting` for the person to
approve work (a design, an architecture, options), it has a `review-page` artifact linked from it. If the project's
process names a report tool, the brief says to use it. If the agent handed over without one, send it back to build it
rather than asking the person to read raw notes. A gate that agents decide is tagged `gate` only; you close it yourself when it passes.

## 5. While waiting, watch
When only the person can unblock you, run this in the background rather than idling or ending; it keeps the heartbeat
and exits when an answer arrives, which wakes you. Then go to step 3.

```bash
API=<API>; KEY=<KEY>; since=$(date -u +%Y-%m-%dT%H:%M:%SZ)
while :; do
  curl -s "$API/api/nodes/$KEY/tree?depth=10&includeClosed=true&full=true&limit=5000" |
    grep -o '"answeredAt":"[^"]*"' | cut -d'"' -f4 | awk -v s="$since" '$0 > s { f = 1 } END { exit !f }' && break
  curl -s -X PUT "$API/api/nodes/$KEY" -H 'Content-Type: application/json' \
    -d "{\"properties\":{\"orchestratorSeenAt\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"},\"silent\":true}" >/dev/null
  sleep 60
done
```

## 6. Final report
When the run's work is all finished, report it to the person before handing over, and keep a copy as an artifact of the
scope. Take the figures from Aura, not from memory, and say "not recorded" where there is nothing to take them from.
- **Sources:** `get_usage(<KEY>)` for tokens, estimated cost and agent time (and on a feature or story for its own);
  `get_tree(<KEY>, includeClosed=true)` for the items; `get_node(<item>)` for each item's events, which carry its status
  changes and answers, with their times.
- **Time:** elapsed for the run and for each feature and story (first `InProgress` to last `Done`), agent time beside
  it, and how much of the elapsed time was spent waiting: on the person (`Waiting` until the next status change) and at
  gates (waiting until the `answer`).
- **Tokens and cost:** by role and model, and per item. Say that costs are client-side estimates, how much was the
  orchestrator session's (the whole session, not only this run), and anything unrecorded or unattributed.
- **Rework:** fix rounds (developer agents on a story beyond the first) per story, and failed gates (answers asking for
  changes, or decisions of `changes`).
- **Throughput:** stories finished, art assets delivered, and the proposals raised and how each was sorted (accepted,
  dropped, or still with the person).

## 7. Hand over
Before ending: record what is in flight (`add_event` on the scope), then clear the claim with
`update_node(<KEY>, properties={"orchestratorSession": null, "orchestratorSeenAt": null})`.
