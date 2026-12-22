---
name: workitem
description: Pick up a work item. For new work (no Aura node yet) it sets everything up from the Jira ticket: an Aura workstream, a docs folder and an overview.md. For existing work it gives a status update from Aura, any handover.md, the live Jira ticket with comments and the overview, so a fresh session can carry on. Usage: /aura:workitem PLAT-250
---

# Workitem: set up new work, or pick up existing work

One command for starting and resuming a work item:

- **New work** (no Aura node for the key): creates the Aura workstream from the Jira ticket, creates the docs folder,
  writes `overview.md`, then reports.
- **Existing work**: **read-only**. Loads Aura, any `handover.md`, live Jira and the overview, and reports status and
  next steps. It is also how a fresh session takes over after `/aura:handover`.

It never changes Jira (no transitions, no comments), never overwrites an existing folder or `overview.md`, and never
changes an existing Aura node (use `/aura:update` for that). **One exception:** on an agentic workstream whose
orchestrator has stopped, running this skill takes the orchestration over (see *Agentic work*).

Conventions (statuses, `properties`, docs folders): `${CLAUDE_PLUGIN_ROOT}/reference/conventions.md`.
Overview template: `${CLAUDE_PLUGIN_ROOT}/reference/overview-format.md`.

## Instructions

Takes one argument: a work item key (a Jira key such as `PLAT-250`, or a `HUB-<slug>`). If none is given, ask for it;
don't guess.

### 1. Look up Aura
Call the Aura `get_node` tool with the key.
- **Found:** if it is **agentic work** (the node, or any ancestor up its `parent` chain, is an `agentic-workstream`),
  say so, use that `agentic-workstream` as the key from here on, and follow *Agentic work* below. Otherwise this is
  existing work: continue with *Existing work* below.
- **Not found:** this is new work. Continue with *New work* below.
- **Aura tools unavailable:** say so in one line and carry on with the read-only steps that don't need Aura (Jira,
  docs). Don't try to create anything.

### 2. Docs folder
Call Aura's `ping`; `docsFolder` is the root of the work-item folders (absent means it isn't configured: skip the
folder and overview steps and say so). A work item's folder is `properties.docsFolder` (use its last path segment as the
folder name), else the folder matching `<KEY>-*` under `docsFolder`. Under WSL, translate a Windows path (`C:\...`) to
`/mnt/c/...`.

## Existing work (read-only)

3. **Aura.** The node is the primary source for status (`status`, plus `properties.stage`, `status`, `nextStep`,
   `waitingOn`), its links (PRs, Slack, email, docs) and recent events. Call `get_tree` for the work under it (closed
   items are hidden by default).
4. **Handover.** If the work item's folder has a `handover.md`, read it and note its date. If the Aura events are newer
   than the handover, flag that it may be stale and treat Aura as authoritative for status.
5. **Jira (optional).** If a Jira/Atlassian tool is available and the key is a Jira key, load the live issue with all
   its comments. `properties.jira` in Aura is a cached copy (see its `syncedAt`); the live ticket wins if they differ.
   If no Jira tool is available, say so in one line and rely on Aura.
6. **Overview.** Read `overview.md` in the folder if present. If the node has no folder or no `overview.md`, say so
   plainly and offer to create them; **don't create them unprompted** for existing work.
7. **Reply with a concise status update**, not a raw dump:
   - **Current status**: Aura stage/status, Jira status (if loaded), and what the docs/handover say is done.
   - **Open questions or blockers** from Jira comments, the overview or `waitingOn`.
   - **Next steps**: the handover's "Start here" or Aura's `nextStep` if present, then the overview's plan; otherwise
     infer from the gap between the ticket's description/acceptance criteria and what is done.
   - If a handover was found, say so and give its one-line "Start here".
   - If the kind of work has a playbook (`${CLAUDE_PLUGIN_ROOT}/reference/playbooks/`: story, bug-fix, escalation, pr),
     name it as the suggested way to continue.

## Agentic work

3. **Report** from `get_tree` on the scope (`includeClosed=true`, `full=true`, `authoredEvent=true`):
   - **Running agents**, marking as quiet any not heard from for over 20 minutes.
   - **Waiting on you**: only items tagged `user`: those `Waiting`/`Escalated` with their question, and open gates nothing blocks.
   - **Answers not picked up**: items whose `answeredAt` is newer than the scope's `orchestratorSeenAt`.
   - **Ready next**: Pending items with nothing open in `blocked-by`.
   - **Heartbeat**: who `orchestrator` is and how long since `orchestratorSeenAt`.
4. **Hand-off.** Heartbeat within 10 minutes: another session is orchestrating. Say which (`orchestrator`,
   `orchestratorSession`) and **stop; do not take over**. Older or absent: **take over** (running this skill on the
   scope is the request to resume it): follow `${CLAUDE_PLUGIN_ROOT}/skills/orchestrate/SKILL.md` (`/aura:orchestrate`)
   from its first step, which claims the scope and loads the project's team.

## New work (creates the workstream, folder and overview)

<!-- /aura:agentic (skills/agentic/SKILL.md) follows Instructions step 2 and steps 3 to 6 below by number: keep their
     numbers, or update that skill when you change them. -->

3. **Get the ticket.** If a Jira/Atlassian tool is available and the key is a Jira key, load the issue with all its
   comments, and its parent epic if it has one (the real deliverables are often there, and scope changes often live in
   comments). If there is no Jira tool, or the key is not a Jira key (`HUB-<slug>`), ask the user for a title and a line
   of context; don't invent them. If the Jira key can't be found, say so and stop.
4. **Create the Aura workstream** with `create_node`:
   - `type="workstream"`, `key` = the key, `title` = the Jira summary (or the title the user gave),
     `status="Active"`, and `sourceType="jira"` + `sourceId=<key>` for a Jira ticket.
   - Then one `update_node` with `markSynced=true` and `properties` set to a merge of:
     `stage` (matching the Jira status, for example In Development), `status` (one short sentence),
     `nextStep` (the single next action), `waitingOn` if the ticket is waiting, and
     `jira` = `{status, issueType, assignee, sprint, updatedAt, commentCount}` from the live issue.
   - Don't add a link node for the ticket itself; the workstream's `sourceType`/`sourceId` already records it.
5. **Create the docs folder** (only if `docsFolder` is configured): `<docsFolder>/<KEY>-<short-slug>`, where the slug is
   the title lower-cased, hyphenated, and at most about 40 characters. If a `<KEY>-*` folder already exists, use it
   and don't create another. Record it with `update_node` (`properties={"docsFolder": "<KEY>-<short-slug>"}`).
6. **Write `overview.md`** in that folder using the overview template, **only if one doesn't already exist**. Fill it
   from what you actually have: the title, context from the description and parent epic, scope and rules from the
   comments, the acceptance criteria if there are any (note it if there aren't), and open questions. Set *Current state*
   to "Picked up; work not started." Leave anything unknown blank or write "not stated"; don't speculate.
7. **Reply in a few lines**: what was created (the node, the folder path, the overview), a two-sentence summary of the
   ticket, any open questions or gaps (for example no acceptance criteria), and the suggested next step, naming the
   playbook that fits (story, bug-fix, escalation).

## Rules
- Never transition or comment on the Jira ticket. Jira comments are visible to others.
- Never overwrite an existing folder, `overview.md` or Aura node; for those, report and offer. (Taking over a stopped
  agentic workstream is the exception.)
- Never put secrets or tokens in `overview.md`.
- If a step fails (no folder access, Aura error), say which step and carry on with the rest.
