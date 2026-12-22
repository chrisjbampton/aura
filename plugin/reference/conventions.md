# Aura conventions

Aura is a flat graph store: **nodes** joined by typed **relations**. It enforces almost nothing, so everything below is
convention. Following it keeps agents, skills and the web UI consistent. The tools are described by the MCP server
itself (`list_vocab` shows the known types and statuses); this file says how to *use* them.

## Shape

One tree, built with the `parent` relation (one parent per node, no cycles):

```
workstream (PLAT-250)        key = Jira key, or HUB-<slug> when there is no ticket
  └─ story / task / …        a piece of work under it
       └─ subtask
```

- Create a child with `create_node(..., parentKey=<parent>)`; re-parent with `move_node`; `get_tree(KEY)` shows
  everything under a node.
- External things (PRs, Slack threads, emails, meetings, docs, dashboards) are attached with
  `add_link(key, type, title, url, sourceType, sourceId)`. They are nodes too, de-duplicated on `sourceType` +
  `sourceId`, so one PR can hang off several workstreams.
- **A PR node is a child of its workstream** (`parent` relation), not only a `links` reference: after `add_link` run
  `move_node(<PR node>, parentKey=<workstream>)`.
- **Don't add a link node for the workstream's own Jira ticket.** The workstream already records it through
  `sourceType="jira"` + `sourceId`.
- Numeric ids work anywhere a key does. Quote the **key** (`PLAT-250`, `N-123`) in notes and docs.

## Types and statuses

Types: `workstream`, `epic`, `story`, `task`, `defect`, `bug-fix`, `investigation`, `escalation`; references `pr`,
`slack`, `email`, `meeting`, `doc`, `datadog`, `link`. `list_vocab` is the source of truth. An unknown type or status is
saved anyway, with a warning, until you add it with `define_value`.

Statuses are free text. In use:

| Status | Meaning |
|---|---|
| `Pending` | Ready to be worked. |
| `InProgress` | Being worked. |
| `Blocked` | Waiting on someone/something; reason in `properties.blockedReason`. |
| `Escalated` | Needs a human; question in `properties.escalation.question`. Shown to the person only when also tagged `user`. |
| `Parked` | Set aside. |
| `Proposed` | Suggested outside the current task; awaiting triage. |
| `Active` / `Waiting` | Workstreams/epics: in motion / waiting on `properties.waitingOn`. |
| `Done`, `Failed` | **Closed**: hidden from lists unless `includeClosed`. |

**Snooze is a date, not a status:** `update_node(key, snoozeDays=N)` (or `snoozedUntil`) hides a node until then;
`unsnooze=true` shows it again.

**Marking a node Done:** if it has open descendants, the response warns and leaves them alone. Ask the user whether to
close them too; if yes, repeat with `cascadeDescendants=true`.

## Working a task by hand

| Intent | Call |
|---|---|
| Note / progress | `add_event(key, text)` or `update_node(key, note=…)` |
| Start | `update_node(key, status="InProgress", note=…)` |
| Finish | `update_node(key, status="Done", note=<summary>)` |
| Fail | `update_node(key, status="Failed", note=<reason>)` |
| Block | `update_node(key, status="Blocked", properties={"blockedReason": …}, note=…)`; add `link_nodes(key, "blocked-by", <blocker>)` if the blocker is a node |
| Escalate (to the person) | `update_node(key, status="Escalated", addTags="user", properties={"escalation": {"question": …, "answer": null}}, note=…)` |
| Answer | `update_node(key, status="Pending", properties={"escalation": {"answer": …}}, note="Answer: …")` |
| Snooze | `update_node(key, snoozeDays=N)` |

A status change is logged as an event automatically; `note` adds context to it.

## Agents and artifacts

The web UI's **Agentic work** and **Agents** pages are drawn from these conventions.

- A run of the agentic process is a node of type `agentic-workstream`: one scope, with its work, gates and agents under
  it. It works like a `workstream`, and keeps such runs apart from ordinary ones. The orchestrator sets
  `properties.orchestrator` (who is running it) and `properties.scopeSince` (when this scope began).
- **Heartbeat:** the orchestrator also keeps `properties.orchestratorSession` (its Claude Code session id),
  `orchestratorSeenAt` (ISO 8601, refreshed every few minutes while it runs), `repo` (the full path of the folder the
  session runs in: a session only resumes from there) and optionally `process` (the project's process document). With
  nothing heard for 10 minutes on an open scope, the web UI says it is not running and offers to resume it.
- **Usage:** with telemetry turned on (see Aura's README), tokens and estimated cost are counted against nodes by id.
  A subagent's go to the `agent` node with its `agentId`, so record the id the Agent tool returns. The orchestrator's
  own go to the node that records its session id: add it to `properties.sessionIds` (an array of every session that has
  run the scope; never cleared, unlike `orchestratorSession`). `get_usage(key)` reports the totals for a node's subtree.
- **Waiting on the person:** **only a node tagged `user` is waiting on the person.** An agent that needs them tags its
  item `user` and sets it `Waiting` with `properties.waitingOn` (the question), and `options` (strings) and
  `recommended` (one of them) where it can, then **finishes; it does not wait**. Remove the tag if the question stops
  being theirs. A task tagged `gate` and `user` is approved or sent back by them instead. A `gate` without `user` is an
  agent's gate (a review or test run that agents decide): it shows as progress, with no buttons, and the server refuses
  an answer to it. The web UI records the person's reply as an `answer` event and
  `answeredAt`, with `answer` and status `Done`, or for a gate `decision` = `approved` (Done) or `changes` (stays open).

- Work is `agentic-workstream` (or `workstream`) → `epic` → `story` / `task` / `art` through `parent` (`art` is one asset to generate, under the
  work item that needs it); dependencies are `blocked-by`. Tag a task `gate` when
  it needs a test run or review before what follows, and add `user` as well when that approval is the person's.
- Work an agent suggests outside its own task is created with status `Proposed` and waits for triage. Set
  `properties.proposedBy` to the proposing agent's node key (and give `author`). A ticket's child issues brought in by
  `/aura:agentic` are `Proposed` too, keyed by their Jira key, with `imported: "jira"` and `proposedBy` = the scope.
- **The Proposals node.** In an agentic workstream, proposals and imported child issues go under one holder, never
  straight under the scope or among the planned work: key `<scope key>-proposals`, type `epic`, title `Proposals`,
  status `Active` (so it is not picked up as work), parent the scope. Whoever files the first one creates it;
  `create_node` with that key returns the existing node otherwise. An item accepted by the person stays under it until
  the orchestrator takes it into the plan, or the person moves it.
- Each running AI agent is a node of type `agent` whose **parent is the work item it is working on** (a helper's parent is
  the agent that started it). Properties, all optional strings: `role`, `model`, `agentId`, `worktree`, `branch`,
  `startedAt`, `endedAt`, `result`. Status `InProgress` while running, then `Done` or `Failed`.
- **Brief marker lines.** Every brief for an agent has these two lines, each on a line of its own:

  ```
  Aura work item: <KEY>
  Aura agent node: <KEY>
  ```

  The plugin's hooks read them when the Agent tool is called: both nodes are set `InProgress` (unless closed, already
  `InProgress`, `Proposed`, or `Waiting`/`Escalated` and tagged `user`), and the agent's id is written to the agent node's `agentId`. Create the agent node first. A foreground
  agent's id arrives only when it finishes; a background agent's arrives at launch. If Aura is down the hooks do nothing
  and say nothing (they log to `aura-hook.log` in the temp folder).
- **Context** is guidance for whoever works a node: `properties.context`, a markdown string, on any node. What an agent
  is handed is the context of every node above its work item, broadest first, then the item's own (`get_context(key)`).
  **Where two levels disagree, the nearer one wins** (item over epic over scope). `properties.contextFor` is guidance
  for one role only: an object of role name to markdown (`{"reviewer": "be strict on persistence"}`), handed only to
  `get_context(key, role=<that role>)`, after the shared context of the same node.
- **The team profile:** a scope run by the Aura team carries `properties.profile`, the project's resolved team
  (`team/profile.md`): roles with their agent, model and instruction file paths; outlines of steps; the project's paths,
  branches, commands and tools; the commit and `profileHash` it was read at. The orchestrator copies it there and
  refreshes it; it holds paths, never instruction text. `get_context(key, role)` lists the files for the role and the
  item's step (the nearest `properties.step` above it, with its `outline`), the step's brief, and the project's facts.
- **Steps:** a node laid out from an outline carries `step`, `outline` and `role`; a gate also `gateKind` (`person` or
  `tests`). A step with `container: true` (Stories) holds the real work as children.
  Only the person and the orchestrator write it; **agents read it and never write it**, at the start and again at each
  milestone. Keep it short (the web UI warns past about 4,000 characters) and point to documents for detail.
- **Inputs** are the artifacts to read before working a node: `link_nodes(<work item>, "context-input", <artifact>)`,
  where the artifact is a `doc` or `link` node with a `kind`. `get_context` lists those of the item and of every node
  above it, broadest first and each once; they add up, they never override. It gives where each is, not its contents:
  open the files yourself. `links` still means "this node produced it".
  Only the person and the orchestrator set inputs. **An agent may create artifact nodes but never adds `context-input`
  to its own item.** A file not yet in Aura is registered first (`add_link` from the node that produced or supplied it).
- An agent comments on its **work item** with `add_event(..., author=<agent node key>)`. Comment at least every 20 minutes:
  the Agents page flags an agent that has been quiet longer.
- Something an agent produced is an artifact: `add_link(key, type="doc" or "link", title, url, kind=…)`, where `url` is an
  `http(s)` address or a file's full path and `kind` is e.g. `review-page`, `design-note`, `screenshot`, `contact-sheet`,
  `report`, `log`. Markdown, images and HTML preview in the web UI when they are under an allowed document root (Settings).
  Register it with `add_link` from the item it answers, not with `create_node` and `link_nodes`: the server refuses a
  `doc` or `link` node whose location is under `path` (or any name but `url`).
- **HTML artifacts** (`kind` `review-page`, `contact-sheet` or `report`) must be **self-contained**: CSS and scripts
  inline, images and fonts as `data:` URIs, 50 MB at most. They are shown sandboxed, with no network, no access to Aura
  and no same origin: external files do not load, `fetch` fails and `localStorage` is unavailable, so keep state in the
  page and offer a copy button or download for anything the person should send back. HTML in the work-item docs folders
  (the Docs page) is shown the same way, so the same rules apply to it.

## Syncing with an external system

A node that mirrors an external item records where it came from: `sourceType` + `sourceId` (unique together). **One node
per external item, for life.** If a closed item changes at the source, reopen the same node rather than creating a
second.

| Source | `sourceType` | `sourceId` | Mirror lives in |
|---|---|---|---|
| Jira ticket | `jira` | `"PLAT-250"` | `properties.jira = {status, issueType, assignee, sprint, updatedAt, commentCount, lastSeenCommentId}` |
| GitHub PR | `github-pr` | `"<owner>/<repo>#<number>"` | `properties.url`; `status` Open / Merged / Abandoned |

**Always pass `sourceType` and `sourceId` to `add_link` for a PR** (`sourceType="github-pr"`). If `sourceType` is omitted
the server defaults it to the node type (`pr`), and de-duplication is on `sourceType` + `sourceId`, so the same PR ends
up as two nodes. Check `list_nodes(type="pr", sourceId=…)` first.

After refreshing a node from its source, call `update_node(key, markSynced=true, …)`. To find what needs syncing:
`list_nodes(sourceType="jira", syncedBefore=<ISO cut-off>)`. The `properties.jira` copy can be days old: read the live
ticket before acting on it.

## Workstreams

`type="workstream"`, `key` = Jira key or `HUB-<slug>`. Columns: `status` (`Active` | `Waiting` | `Parked` | `Done`),
`priority`, `tags`. Everything else lives in `properties`:

| Field | Where |
|---|---|
| One-line status | `properties.status` |
| Stage (e.g. In Development, In PR Review, Awaiting Verification) | `properties.stage` |
| What to do next | `properties.nextStep` |
| Who/what it is waiting on, and since when | `properties.waitingOn` / `properties.waitingSince` |
| Work-item docs folder | `properties.docsFolder` (see below) |
| Jira snapshot | `properties.jira.*`, plus `markSynced` |

`properties` is **merged**: pass only the keys you change; a `null` value removes a key. A log line is `add_event`.

## Work-item docs folders

Aura's Settings page has a **docs folder**: a directory holding one sub-folder per work item, named `<KEY>-<short-slug>`
(for example `PLAT-250-login-bug`). `ping` returns it as `docsFolder` (absent when it isn't configured, in which case
skip the docs steps and say so). Each folder normally holds:

- `overview.md`, written first and kept current (format: `overview-format.md`)
- `handover.md`, written by `/aura:handover`
- anything else the work produces (`investigation.md`, `implementation.md`, notes)

`properties.docsFolder` records the folder. Older nodes may store a path such as `story/PLAT-250-login-bug`: use the last
path segment as the folder name under the docs folder. If the docs folder is a Windows path (`C:\...`) and you are
running under WSL, use `/mnt/c/...`. Marking a node Done archives its folder automatically.
