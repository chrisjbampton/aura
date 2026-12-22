# Aura plugin for Claude Code

Adds Aura (a graph of work shared by you and your AI agents) to Claude Code:

- the **Aura MCP server**, with tools to list, create, update, link and move work items;
- **`/aura:workitem KEY`**: start or resume a work item. For new work it creates the Aura workstream from the Jira
  ticket, the docs folder and `overview.md`; for existing work it is read-only and reports status from Aura, the
  handover, live Jira (if available) and the overview;
- **`/aura:agentic KEY [goal]`**: start a work item as agentic work. The same set-up as `/aura:workitem` (node, docs
  folder and overview from the Jira ticket), but the node is an `agentic-workstream`, the ticket's open child issues
  come in as proposals, and it carries on as `/aura:orchestrate`;
- **`/aura:update [KEY]`**: a quick, cheap checkpoint that writes the current stage, next step, blockers and a short
  progress note to the Aura node(s); meant to be run regularly during a session;
- **`/aura:handover [KEY]`**: write a `handover.md` so a fresh session can pick the work up;
- **hooks** on the Agent tool: a brief with the lines `Aura work item: KEY` and `Aura agent node: KEY` marks those
  nodes `InProgress` and records the agent's id (`aura-mcp hook`; see `reference/conventions.md`);
- **the Aura team** (`team/`, `agents/`, `skills/orchestrate/`): **`/aura:orchestrate SCOPE`** runs an
  `agentic-workstream` as orchestrator, with **designer, architect, developer, reviewer and integrator** agents
  (`aura:designer` and so on). Each role's method is a file in `team/roles/`; the process is `team/process.md`. A
  project describes itself in `.aura/project.json` (`team/profile.md`): its paths, branches and test commands, and it
  can extend any role with an additions file, replace it with its own agent, add roles (such as an art agent working a
  request queue), and change the steps of each kind of goal. `tools/aura_team.py` checks and resolves a profile and lays
  out a goal in Aura; `tools/review_report.py` builds the self-contained review pages the person decides from (needs
  Python 3.10+ and Pillow). **To build a project's team, start with `team/building-a-team.md`**;
- **guides** (`guides.json`): the how-tos and references above are built into Aura too, readable on the web UI's
  Guides page and through the MCP tools `list_guides` and `get_guide`;
- reference docs the skills use: Aura conventions, the work-item overview format, and starter playbooks for stories,
  bug fixes, escalations, post-merge tidy-up and orchestrating (`reference/`).

## Setup

The plugin talks to a local **Aura server**, which the Aura package installs. Run the package's installer first
(`install.ps1` on Windows, `./install.sh` on macOS/Linux): it starts the server, points this plugin's MCP config at the
installed `aura-mcp`, and registers the plugin with Claude Code. Then restart Claude Code and open
<http://localhost:5100>. Set the docs folder on the Settings page so `/aura:handover` knows where to write.

Jira steps in `/aura:workitem` use whatever Jira/Atlassian MCP tool you have connected; without one they are skipped.
