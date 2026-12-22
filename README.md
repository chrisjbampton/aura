# AURA — a graph of work

<img width="1969" height="927" alt="image" src="https://github.com/user-attachments/assets/7b0a7eef-f9db-4490-9240-481d68172c01" />


**Status:** In Development

> Read by the IT Self-Service Portal's status sync (WF14); the deploy workflow updates it on a successful deploy to `main`. Keep the exact format `**Status:** <In Development|Live>`.

AURA is a small local store for tracking work, shared by you and your AI agents (Claude Code). Everything is a **node**
(a workstream, epic, story, task, PR reference, …) joined to other nodes by typed relations (`parent`, `blocked-by`,
`links`, …), with an append-only history on each. It runs on your machine: a web UI and HTTP API backed by SQLite, plus
an MCP server and a Claude Code plugin so Claude can read and update the same data.

## Get it running

1. Download the package for your platform (`aura-<version>-win-x64`, `osx-arm64`, `osx-x64` or `linux-x64`) from the
   [Releases](../../releases) page and unzip it.
2. Run the installer:
   - **Windows** (PowerShell as Administrator): `.\install.ps1`
   - **macOS / Linux:** `./install.sh`

   It starts `aura-server` in the background, serves the UI at <http://localhost:5100>, and installs the Aura plugin
   into Claude Code (the MCP server plus the `/aura:` skills). If `claude` isn't on your PATH, it prints the two
   commands to run later.
3. Restart Claude Code, then open <http://localhost:5100> and set your **docs folder** on the Settings page. The skills
   keep each work item's `overview.md` and `handover.md` there.
4. Check it: ask Claude to call the Aura `ping` tool. It returns `ok` and the server time.

From source: `dotnet run --project Aura.Api` (port 5100). The database is created on first start.

## Usage and cost

Claude Code can send Aura what each model request used, and Aura rolls it up per agent, role, work item and run (the
**Usage** card on a run's page, `GET /api/nodes/{key}/usage`, and the `get_usage` MCP tool). It is off until you turn it
on, for example in a project's `.claude/settings.json` (or your user settings, for every project):

```json
{
  "env": {
    "CLAUDE_CODE_ENABLE_TELEMETRY": "1",
    "OTEL_LOGS_EXPORTER": "otlp",
    "OTEL_EXPORTER_OTLP_PROTOCOL": "http/json",
    "OTEL_EXPORTER_OTLP_ENDPOINT": "http://localhost:5100"
  }
}
```

Start a new session afterwards. Aura receives the logs at `/v1/logs`, keeps only the `claude_code.api_request` events
(model, tokens, estimated cost, duration, session and agent ids, and a fixed list of the event's other technical
attributes) and drops everything else. Nothing that identifies the user or account, such as email, is stored. It accepts `http/json` only. Costs are Claude Code's own
client-side estimates, not billed amounts. Telling subagents apart needs Claude Code 2.1.310 or later.

A request is counted against a node by id: an `agent` node's `agentId`, or the session ids a node records
(`sessionId`, `sessionIds` or `orchestratorSession`). See
[the conventions](plugin/reference/conventions.md). Requests made in the same period that no node claims are reported as
unattributed. Usage is
local telemetry, not tracked work: export and import deliberately leave it out.

## Using the `/aura:` skills in Claude Code

A work item is identified by its key: a Jira key such as `PLAT-250`, or `HUB-<slug>` for work without a ticket.

| Skill | Use it to |
|---|---|
| `/aura:workitem PLAT-250` | **Start or pick up work.** For a new key it creates the Aura workstream from the Jira ticket, a docs folder and an `overview.md`. For existing work it is read-only and reports status, blockers and next steps from Aura, any `handover.md`, the live Jira ticket and the overview. |
| `/aura:update [PLAT-250]` | **Checkpoint your progress.** Records the current stage, status line, next step, what you're waiting on and a short note in Aura. It's cheap, so run it often. It writes only to Aura. |
| `/aura:handover [PLAT-250]` | **Stop or pass on work.** Writes a `handover.md` capturing decisions, dead ends, code state and where to start, and links it from the workstream, so a fresh session can take over. |

A typical flow: `/aura:workitem PLAT-250` to start, `/aura:update` as you go, `/aura:handover` when you stop, and
`/aura:workitem PLAT-250` again in the next session to pick up where you left off.

The Jira steps use whatever Jira/Atlassian MCP tool you have connected and are skipped without one. The skills never
change Jira.
