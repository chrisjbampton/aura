# AURA — a graph of work

<img width="1969" height="927" alt="image" src="https://github.com/user-attachments/assets/7b0a7eef-f9db-4490-9240-481d68172c01" />


**Status:** In Development

> Read by the IT Self-Service Portal's status sync (WF14); the deploy workflow updates it on a successful deploy to `main`. Keep the exact format `**Status:** <In Development|Live>`.

AURA is a small store for tracking work, shared by a human and AI agents (Claude Code). Everything is a **node**
(a workstream, epic, story, task, PR reference, …) and nodes are joined by typed **relations** (`parent`,
`blocked-by`, `links`, …). It is a flat data store: there are no workflow rules, no claiming, and no
status-transition checks. Callers decide what statuses mean; AURA remembers.

| Project | What it is |
|---|---|
| `Aura.Api` | ASP.NET minimal API + SQLite store (`aura-server` in packages). Listens on `http://localhost:5100`. Also serves the web UI. |
| `Aura.Mcp` | stdio MCP server (`aura-mcp` in packages). A thin client that turns tool calls into HTTP calls to `Aura.Api`. |
| `Aura.Transfer` | Console tool: exports the database to one JSON file and imports it into SQLite (see below). The same export/import is on the UI's Settings page. |
| `Aura.Web` | React + TypeScript + Vite UI: overview, node list, hierarchy (drag to re-parent), node editor, vocabulary, docs browser. |

```
Claude Code ──stdio──> Aura.Mcp ──HTTP──> Aura.Api ──> SQLite (aura.db)
                                              ▲
                          Browser ── Aura.Web ┘ (static files served by the API)
```

## Data model

**Node** — the only entity.

| Column | Notes |
|---|---|
| `Key` | Unique human id: a Jira key (`PLAT-250`), `HUB-<slug>`, or `N-<id>` if none is given. Cannot be all digits. |
| `Type` | `workstream`, `epic`, `story`, `task`, `pr`, … (see Vocabulary). |
| `Title`, `Body` | Title ≤ 500 chars; body is markdown. |
| `Status`, `Priority` | Free-text status; priority 1–4 (1 = highest). Both optional on any type. |
| `Tags` | Comma-separated; filtered by exact tag. |
| `SourceType`, `SourceId` | Where it came from (`jira` + `PLAT-250`). Unique together, so creating from the same source returns the existing node. |
| `SyncedAt` | When it was last refreshed from its source. "Needs sync" = has a source and `SyncedAt` is null or stale. |
| `SnoozedUntil` | Hidden from lists while in the future; reappears on its own. No status changes, no background job. |
| `Properties` | JSON object for anything type-specific (`nextStep`, `waitingOn`, `jira: {…}`, `docsFolder`, …). Updates are **merged**, not replaced. |
| `Version` | Row version; pass it back as `expectedVersion` for an optimistic lock. |

**Edge** — `From <type> To`, with a `Rank` for manual ordering among edges pointing at the same node.
`parent`: From is a child of To. `blocked-by`: From is blocked by To. `links`: From references To.
`related` is symmetric and stored once. The only enforced rules: no self-links, no duplicates, and for `parent`
**one parent per node and no cycles** (a new parent replaces the old one). Every other relation type is unrestricted.

**Event** — append-only history on a node: notes, comments and automatic `status` changes ("Pending → Done").

**External references** (PRs, Slack threads, emails, meetings, docs) are ordinary nodes of type `pr`, `slack`, …,
de-duplicated on `SourceType` + `SourceId` and attached with a `links` relation, so one PR can hang off several nodes.

**Vocabulary** — a table of known node types, statuses and relation types. Statuses can be global or specific to a
node type, and can be marked *closed* (hidden from lists by default, e.g. `Done`). It is **advisory**: an unknown
value is saved as given and the response carries a warning listing the known values. Matching is case-insensitive and
saved with the vocabulary's spelling. Seeded on first start; edit it with `define_value` or the Vocabulary page.

## Quick start

**From a package** (what you hand to other people): unzip `aura-<version>-<platform>`, then run `install.ps1` as
Administrator on Windows or `./install.sh` on macOS/Linux. It starts `aura-server` in the background (Windows service,
macOS LaunchAgent, or Linux systemd user service), serves the UI at <http://localhost:5100>, and prints the
`claude mcp add aura -- <path>` command that registers the MCP server. See `packaging/README.txt` for what recipients see.

**From source:** `dotnet run --project Aura.Api` (port 5100). Nothing else to install: the API creates its SQLite
database on first start (migrations and vocabulary seed included).

Call `ping` from Claude — it returns `ok` and the server time.

## Configuration

Settings live in three places, depending on whether changing them needs a restart.

| What | Where | Notes |
|---|---|---|
| Docs folder, archive folder | **Settings page** in the UI (stored in the database) | Empty = the Docs feature is off. Must exist on the machine running `aura-server`. The archive defaults to `<docs folder>-archive`. |
| Theme (light / dark / system) | Sidebar or Settings page | Stored per browser. |
| Port and bind address | `Urls` in `appsettings.json` next to `aura-server` (or env `Urls`) | Default `http://localhost:5100`: **loopback only**, because there is no authentication. Needs a restart. Shown read-only on the Settings page. |
| Database file | `Database:Path` in `appsettings.json` (or env `Database__Path`) | Default `%LOCALAPPDATA%\Aura\aura.db` on Windows, `~/.local/share/Aura/aura.db` on macOS/Linux. **A Windows service runs as LocalSystem, so `install.ps1` sets an absolute path (`C:\ProgramData\Aura`).** |
| Where `aura-mcp` finds the server | first of: `--url <url>` argument, env `AURA_API_BASE_URL`, `apiBaseUrl` in `~/.aura/config.json`, `AuraApi:BaseUrl` in its `appsettings.json`, then `http://localhost:5100` | The MCP server cannot read this from the UI, since it needs the URL before it can reach the server. The installers write `~/.aura/config.json` when you pick a non-default port. |
| UI → API address | Nothing to set: the UI calls the server it was loaded from | `VITE_API_BASE_URL` at build time only if you host the UI separately; `npm run dev` proxies `/api` to `VITE_DEV_API`. |

The web UI and the API are the same server, so the endpoints are identical on every platform.

## MCP tools

Tool names are snake_case; `?` marks optional parameters. Write tools accept `silent` to return only a minimal
`{ok, id, key, version, warnings}`.

| Tool | Parameters | Notes |
|---|---|---|
| `ping` | – | Connectivity check. |
| `list_nodes` | `type?`, `status?`, `excludeStatus?`, `tag?`, `q?`, `sourceType?`, `sourceId?`, `syncedBefore?`, `parent?`, `roots?`, `rel?` + `of?` + `dir?`, `includeClosed?`, `includeSnoozed?`, `snoozedOnly?`, `updatedSince?`, `full?`, `sort?`, `limit?` | Hides closed and snoozed by default; sorted by priority (or `sort=updated`). `parent=X` = children of X in manual order. `rel=blocked-by of=X` = what X is blocked by (`dir=in` reverses). `syncedBefore` = nodes needing a sync. |
| `get_node` | `key`, `eventLimit?` | Fields, properties, relations both ways, recent events, `version`. |
| `create_node` | `type`, `title`, `key?`, `status?`, `priority?`, `body?`, `tags?`, `sourceType?` + `sourceId?`, `properties?` (JSON string), `parentKey?`, `snoozedUntil?`, `author?` | Idempotent on key or source. |
| `update_node` | `key`, `newKey?`, `type?`, `title?`, `status?`, `priority?` (0 clears), `body?`, `tags?` / `addTags?` / `removeTags?`, `sourceType?`/`sourceId?`, `markSynced?`/`syncedAt?`, `snoozeDays?` / `snoozedUntil?` / `unsnooze?`, `properties?` (merge patch; null removes a key), `note?`, `author?`, `expectedVersion?` | Only passed fields change; empty string clears text. A status change is logged as an event automatically. Setting a node Done while it has open descendants leaves them alone and returns a warning listing them, so the agent can ask you; repeat with `cascadeDescendants=true` to close them too. |
| `delete_node` | `key` | Removes its events and every relation to/from it; children become top level. |
| `add_event` | `key`, `text`, `kind?`, `author?` | Note/comment, ≤ 4000 chars. |
| `link_nodes` | `key`, `type`, `target`, `remove?` | Add/remove a relation. |
| `add_link` | `key`, `type`, `title`, `url?`, `sourceType?`, `sourceId?`, `status?`, `relation?` | Create-or-reuse a reference node and attach it. |
| `move_node` | `key`, `parentKey?`, `beforeKey?` | Re-parent and/or reorder. |
| `get_tree` | `key`, `depth?`, `relation?`, `includeClosed?` | Nested descendants. |
| `get_counts` | – | Counts by type and status; which statuses are closed. |
| `list_vocab` | `kind?` | Known types, statuses, relation types. |
| `define_value` | `kind`, `value`, `appliesTo?`, `description?`, `closed?`, `sort?`, `remove?` | Add/update/remove a vocabulary entry. |

## HTTP API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/nodes`, `/api/nodes/counts` | List (same filters as `list_nodes`), counts |
| POST | `/api/nodes` | Create |
| GET / PUT / DELETE | `/api/nodes/{keyOrId}` | Read / update / delete |
| GET | `/api/nodes/{keyOrId}/tree` | Descendants |
| POST | `/api/nodes/{keyOrId}/events`, `/links`, `/edges`, `/move` | Add event, reference, relation; re-parent/reorder |
| DELETE | `/api/nodes/{keyOrId}/edges?type=&target=` | Remove a relation |
| GET | `/api/edges?type=` | All edges as key pairs |
| GET / POST / DELETE | `/api/vocab` | Vocabulary |
| GET / PUT | `/api/settings` | Docs/archive folders (PUT) and read-only runtime info |
| GET | `/api/export` | Whole database as one JSON file |
| POST | `/api/import[?replace=true]` | Load an export file; refuses a database that already has nodes unless `replace=true` |
| GET | `/api/files/workitems`, `/{folder}/{filename}`; POST `/{folder}/open`, `/{folder}/archive` | Work-item docs. Need a docs folder (Settings); paths are confined to it. `open` uses the platform's file manager (Explorer / Finder / xdg-open). |

Responses omit null fields. Errors are `{error}` with a 4xx status; a failed `expectedVersion` check is a 409.

## Build, package and register

```bash
./package.sh                 # all platforms: win-x64 osx-arm64 osx-x64 linux-x64 -> dist/aura-<version>-<rid>.zip|tar.gz
./package.sh osx-arm64       # just one
SKIP_WEB=1 ./package.sh      # reuse Aura.Web/dist instead of rebuilding the UI
```

Each package is self-contained (no .NET install needed): `server/aura-server`, `mcp/aura-mcp`, install and uninstall
scripts and a short README. The version comes from the `VERSION` file. Any host can build every target.

CI (`.github/workflows/build.yml`) packages on Windows, macOS and Linux, starts the packaged server and runs
`tests/smoke.sh` against it, so API behaviour is checked on each OS. Run the smoke test yourself with
`tests/smoke.sh http://localhost:5100` (against a scratch database).

`publish.sh` and `publish.ps1` are the original developer-machine deploy scripts (MCP to `~/mcp-build` for WSL;
Windows service `AuraApi` to `C:\dev\mcp-build`). They are unchanged and not used for packages.

Register the MCP server in Claude Code (the installers print this with the right path):

```bash
claude mcp add aura -- /path/to/aura-mcp                     # default server URL
claude mcp add aura -- /path/to/aura-mcp --url http://localhost:5200
```

Restart Claude Code (or `/mcp` reconnect) after upgrading so it loads the new tools.

**macOS:** the binaries are not signed with a Developer ID. `install.sh` clears the quarantine flag and ad-hoc signs them;
without that Gatekeeper (and Apple Silicon) refuses to run downloaded programs. Proper notarisation needs an Apple
Developer account.

**Upgrading on Windows:** the installer stops the service before copying. Close Claude Code sessions first — each one
keeps `aura-mcp.exe` open, which blocks the copy.

## Development

```bash
dotnet build Aura.Api/Aura.Api.csproj && dotnet build Aura.Mcp/Aura.Mcp.csproj
cd Aura.Web && npm install && npm run dev      # Vite dev server; /api is proxied to a running Aura.Api
```

`node_modules` contains native binaries for the OS that ran `npm install`, so it **cannot be shared between Windows and
WSL**. Run `npm ci` on whichever OS you build on (`package.sh` always does). A dev build of `Aura.Api` finds
`Aura.Web/dist` by walking up from its output folder.

**Migrations** live in `Aura.Api/Migrations`. Generate them with the EF CLI — never hand-write them:

```bash
dotnet ef migrations add <Name> --project Aura.Api
dotnet ef database update --project Aura.Api
```

Logs go to `logs/log-*.txt` next to each executable; the MCP server's stdout is reserved for the MCP protocol.

## Claude Code plugin

`plugin/` is a Claude Code plugin: the Aura MCP server plus `/aura:workitem` (sets up new work from its Jira ticket: workstream, docs folder and `overview.md`; read-only status for existing work) and
`/aura:update` (quick checkpoint of stage, next step and progress into Aura), and `/aura:handover` (write a `handover.md` for a fresh session), with reference docs under `plugin/reference/`
(conventions, the overview format, and starter playbooks for stories, bug fixes, escalations and post-merge tidy-up).

Packages carry it as a one-plugin local marketplace (`marketplace/`). The installers copy it to `~/.aura/marketplace`,
write its `.mcp.json` with the absolute path of the installed `aura-mcp`, and run
`claude plugin marketplace add` / `claude plugin install aura@aura-local` when `claude` is on PATH (otherwise they print
those two commands). The skills find the docs folder through `ping` (`docsFolder`), so set it on the Settings page.
Jira steps use whatever Jira/Atlassian MCP tool the user has connected and are skipped without one.

Develop it with `claude --plugin-dir ./plugin` and check it with `claude plugin validate ./plugin`. The playbooks are
generic starting points: fill in the `(Fill in: …)` placeholders for your team.

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| `ping` fails / connection refused | `aura-server` isn't running, or the MCP's URL points at the wrong port (see below). |
| API fails to start with a SQL error | Database missing, wrong connection string, or an old-schema database (see below). |
| Every write returns a `warnings` entry | The type/status/relation isn't in the vocabulary. It was still saved — add it with `define_value`. |
| `create_node` returns `existing: true` | The key, or `sourceType` + `sourceId`, already exists. |
| An update returns a 409 | `expectedVersion` was stale — re-read with `get_node` and retry. |
| A node is missing from `list_nodes` | It's snoozed or in a closed status; pass `includeSnoozed` / `includeClosed`. |
| Web UI is blank | Build it (`npm run build`) so the API has static files to serve; the server logs a warning when it finds none. |
| Docs page is empty | No docs folder is set (or it does not exist on the server's machine) — set it on the Settings page. |
| `ping` says the server is unreachable | Check the URL: `--url`, `AURA_API_BASE_URL`, `~/.aura/config.json` (the MCP log shows which one it used). |

## Moving data between databases (Aura.Transfer)

**Easiest:** Settings page > *Export to file* on the old server, then *Import* on the new one (or `GET /api/export` and `POST /api/import`). It uses the same file format as the command-line tool below, and works while the server is running. An import into a database that already has data asks you to confirm before replacing it.

The command-line tool is still the way to export from the **old SQL Server** database:

`Aura.Transfer` moves everything (nodes, edges, events, vocabulary, with ids preserved) through one JSON file:

```bash
# export from the old SQL Server database (read-only)
dotnet run --project Aura.Transfer -- export --provider sqlserver --connection "Server=localhost;Database=Aura;User Id=...;Password=...;TrustServerCertificate=True;" --out aura.json
# import into SQLite (default path, or --db <file>); stop the API first
dotnet run --project Aura.Transfer -- import --in aura.json
# share/back up a SQLite database the same way
dotnet run --project Aura.Transfer -- export --provider sqlite --out aura.json
```

`import` refuses a database that already has nodes unless you pass `--replace`, runs in one transaction, and checks the
row counts afterwards (exit code 2 if they differ). The file's vocabulary replaces the seeded one. Row versions are not
exported — nodes get fresh ones, so any `expectedVersion` held from before the move is stale.

SQLite compared with SQL Server: one writer at a time (fine for this workload; WAL is enabled), and text matching is
case-insensitive (`NOCASE`) as before. The old SQL Server migrations are gone: the schema is a single new
`InitialNodeGraph` SQLite migration, so use Aura.Transfer rather than pointing the new API at an old SQL Server database.
