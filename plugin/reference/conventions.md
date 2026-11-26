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
| `Escalated` | Needs a human; question in `properties.escalation.question`. |
| `Parked` | Set aside. |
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
| Escalate | `update_node(key, status="Escalated", properties={"escalation": {"question": …, "answer": null}}, note=…)` |
| Answer | `update_node(key, status="Pending", properties={"escalation": {"answer": …}}, note="Answer: …")` |
| Snooze | `update_node(key, snoozeDays=N)` |

A status change is logged as an event automatically; `note` adds context to it.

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
