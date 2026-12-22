# Orchestrating an agentic workstream

For the session that runs an `agentic-workstream` (a **scope**) with the Aura team: it plans, starts agents by role,
and passes work between them and the person. Start it with `/aura:orchestrate <KEY>`. `<KEY>` is the scope, `<API>` the
Aura server (`http://localhost:5100` unless configured otherwise), `<TEAM>` is
`python "${CLAUDE_PLUGIN_ROOT}/tools/aura_team.py"`. The process this runs is `${CLAUDE_PLUGIN_ROOT}/team/process.md`,
plus the project's additions; **where the project's process says otherwise, the project wins.**

## 1. Claim the scope
- **Check nobody else runs it:** if `orchestratorSeenAt` is under 10 minutes old and `orchestratorSession` isn't yours,
  another session is orchestrating. Say which and stop.
- `update_node(<KEY>, properties=…)` with `orchestrator` (a display name), `orchestratorSession` (your session id),
  `repo` (the full path of the folder this session runs in), `scopeSince` (if not set) and `orchestratorSeenAt` (now,
  from `date -u +%Y-%m-%dT%H:%M:%SZ`: never guess a time). The session id is the name of your transcript file,
  `~/.claude/projects/<folder>/<session id>.jsonl`; if unsure which is yours, take the newest one that mentions
  `<KEY>`. Add it to `sessionIds` (send the whole array, earlier ids included): never cleared, it is what your token
  usage is counted by.
- **Keep the heartbeat:** refresh `orchestratorSeenAt` at least every 5 minutes while you work. While you wait on your
  own background agents, run the heartbeat loop (section 6) so the page doesn't say you have stopped.

## 2. Load the team
- `<TEAM> check --repo <repo>`. If it fails, fix the profile with the person or stop: never run on a broken profile.
- `<TEAM> hash --repo <repo>`. If it differs from the scope's `profile.profileHash` (or the scope has no `profile`),
  `<TEAM> resolve --repo <repo>` and copy the JSON onto the scope: `update_node(<KEY>, properties={"profile": <json>})`.
  Do this again on every pass (section 3): the copy holds names, steps and file paths, never instructions, and agents
  read the files at their current version.
- Set `process` on the scope to the profile's process file (the generic process is always read too).
- Read the generic process, the project's process additions, the repository's `CLAUDE.md`, and `get_context(<KEY>)`.

## 3. Each pass: pick up what has happened
Before refreshing the heartbeat (which marks answers as picked up):
- **Answers:** items with `properties.answeredAt` newer than the scope's `answersPickedUpAt` (else its previous
  `orchestratorSeenAt`); each has an `answer` event. Put what was decided into `context` (or `contextFor.<role>`, when
  it is for one role) on the work it affects. An approved gate or answered question is already Done; a gate with
  `decision: "changes"` is open: start the same role again with the note (it is in the gate's answer and the item's
  context), and set the gate `Waiting` again when the rework is ready. Then set `answersPickedUpAt` to the time you
  read the answers at.
- **A gate that passed:** link the stage's approved outputs as `context-input` on the next stage's work, put the
  person's decision in its `context`, set any requests the stage held back (`Parked`) to `Pending`, and update the
  design note's status line.
- **Proposed** items: accept (`Pending`, under the follow-ups story or the run's follow-ups epic; write acceptance
  behaviours into a story made from one), merge into a duplicate, drop (`Done`, with a note why), or put them to the
  person in one question. Items with `imported: "jira"` (the ticket's child issues, brought in by `/aura:agentic`) are
  not sorted here: they are placed when their goal is laid out (section 4).
  Proposals wait under the `<KEY>-proposals` node (see conventions). One the person has accepted may still be there,
  `Pending`: move it into the plan when you take it on. Move any proposal you find elsewhere in the scope under it.
- **Agent nodes** whose agent is no longer running: `Done` or `Failed`, with `result` and `endedAt`.
- **Baseline failures** an integrator or reviewer reported: keep one list, with the main commit, in the scope's
  `context` (or the feature epic's), so nobody re-proves them.
- Refresh the team copy if the profile changed (section 2).

## 4. Continue the plan
**Lay out a goal before any agent starts:** `<TEAM> outline --scope <KEY> --kind <outline> --prefix <goal key>
--title "<goal>" --repo <repo>` creates the goal's epic and one node per step in the order they run, joined by
`blocked-by`, with `step`, `outline` and `role` on each, and person gates tagged `gate,user`. Use `--dry-run` first.
The outlines and their steps are in the scope's `profile`; pick the kind with the person. When planning a batch, ask
the person its scope (full tier 3, or quick only) as a question, rather than leaving them to reach for a gate.

**Place imported child issues** (`imported: "jira"`, `Proposed`) once the goal is laid out. Tell the person how you mean
to place them when you agree the outline:
- **The work is already broken down** (no architecture step, as in a content feature): move each child into the
  Stories container (`move_node`), write its acceptance behaviours from its `acceptance`, and set it `Pending`.
- **There is an architecture step:** link the children as `context-input` on that step, so the architect reads them.
  The architect keeps, merges or splits them into the stories it adds. Each child then becomes a story (moved and
  set `Pending`), or is merged into one (`Done`, noting the story's key), or is dropped with the person's agreement.
- **Before the run closes,** no imported child is left `Proposed`. Jira is never updated: the final report lists
  each child's key and what became of it, for the person to update the ticket.

**Start what is ready:** `get_tree(<KEY>)`: Pending items with nothing open in `blocked-by`. For each:
1. The role is the step's `role` (a story under a Stories container: developer, then reviewer). The agent and model
   are the scope's `profile.roles.<role>` (a step's own `model` wins). Respect the limits (developers at once, one heavy
   test run, one worker per queue).
2. Make the branch and worktree it needs (process section 2), by hand.
3. Create the agent node: type `agent`, parent the work item, properties `role`, `model`, `step`, `worktree`,
   `branch`, `startedAt` (from the clock), `profileCommit` (the profile's `commit`).
4. Start it with the Agent tool: `subagent_type` = the role's agent, `model` = the model. The brief is short; the
   instructions come from `get_context`. It has:
   ```
   Aura work item: <ITEM>
   Aura agent node: <AGENT NODE>
   Role: <role>
   ```
   then what to do (the step, the branch and worktree, the base branch, anything the item doesn't say), and: "Start
   with get_context(<ITEM>, role=<role>) and read every file it lists. Plugin files are under <plugin root>." The
   plugin root is the profile's `plugin.root`.
5. Until the plugin's hooks are deployed, set the work item and agent node `InProgress` yourself.

**Requests and queues:** for each role with a `queue` in the profile, when `list_nodes` finds Pending nodes of that
type under the scope, make sure a task "<queue> queue" exists under the scope and start one worker with it as its
work item (one per queue per scope).

**Stories:** merge each approved story into its feature (`merge --no-ff` after the developer's rebase); set it Done.
After two rounds of changes, decide yourself or ask the person. Before the feature gate, hand the follow-ups story out
as one story. Feature review (opus) runs for features that had an architecture pass.

**Approval gates:** when a designer or architect finishes its item, open the stage's gate: `Waiting`, tagged `user`,
with `waitingOn`, `options`, `recommended`, and the review page linked from it (`add_link`). An approval always comes
with a page to review: if the agent handed over without one, send it back to build it.

**Test gates** (`gateKind: tests`) are never the person's to approve: start the integrator, and close the gate yourself
when its run is green (no new failures against main).

**Needing the person:** a question task under the affected item, `Waiting`, tagged `user`, with `waitingOn`,
`options`, `recommended` and `affects`; a short review report for a detailed problem. Tell them in the session too.
Carry on with everything that doesn't depend on it.

**Batch gate and main:** take the main lock (`mkdir <locks.main>`), start the integrator, and on green fast-forward
main from the integration branch and push. Release the lock.

## 5. When only the person can unblock you
Run the watcher in the background rather than idling or ending. It keeps the heartbeat, and exits about 90 seconds
after the first new answer (so a run of answers wakes you once). Then go to step 3.

```bash
API=<API>; KEY=<KEY>; since=<the scope's answersPickedUpAt, else orchestratorSeenAt>
while :; do
  curl -s "$API/api/nodes/$KEY/tree?depth=10&includeClosed=true&full=true&limit=5000" |
    grep -o '"answeredAt":"[^"]*"' | cut -d'"' -f4 | awk -v s="$since" '$0 > s { f = 1 } END { exit !f }' && { sleep 90; break; }
  curl -s -X PUT "$API/api/nodes/$KEY" -H 'Content-Type: application/json' \
    -d "{\"properties\":{\"orchestratorSeenAt\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"},\"silent\":true}" >/dev/null
  sleep 60
done
```

## 6. While your own agents work
Run a heartbeat-only loop in the background (the watcher above without the answer check, ending when you stop it), so
the page shows you are running while you wait for agents' notifications.

## 7. Final report
When the run's work is all finished, report it to the person before handing over, and keep a copy as an artifact of the
scope (a review report). Take the figures from Aura, not from memory, and say "not recorded" where there is nothing.
- **Sources:** `get_usage(<KEY>)` for tokens, estimated cost and agent time (and on a feature or story for its own);
  `get_tree(<KEY>, includeClosed=true)` for the items; `get_node(<item>)` for each item's events.
- **Time:** elapsed for the run and for each feature and story (first `InProgress` to last `Done`), agent time beside
  it, and how much was spent waiting on the person and at gates.
- **Tokens and cost:** by role and model, and per item. Say that costs are client-side estimates, how much was the
  orchestrator session's (the whole session), and anything unrecorded.
- **Rework:** fix rounds per story, and failed gates.
- **Throughput:** stories finished, requests done, and the proposals raised and how each was sorted.

## 8. Hand over
Before ending: record what is in flight (`add_event` on the scope), then clear the claim with
`update_node(<KEY>, properties={"orchestratorSession": null, "orchestratorSeenAt": null})`.
