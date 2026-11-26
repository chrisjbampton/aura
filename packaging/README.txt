AURA @VERSION@ (@RID@)
=====================

A graph of work: nodes, relations and history, shared by you and your AI agents. Everything runs locally.

Two programs:
  server/  aura-server   the web UI, the HTTP API and the SQLite database. Runs in the background.
  mcp/     aura-mcp      the MCP server for Claude. A thin client that talks to aura-server.
  marketplace/           the Claude Code plugin (installed for you by the installer).

INSTALL
  Windows (run PowerShell as Administrator):   .\install.ps1
  macOS / Linux:                               ./install.sh

  The installer copies the programs, starts aura-server in the background (a Windows service, a macOS
  LaunchAgent, or a Linux systemd user service) and installs the Aura plugin into Claude Code (the Aura MCP server
  plus /aura:workitem, /aura:update and /aura:handover). If `claude` isn't on PATH it prints the two commands to run later.
  Restart Claude Code, then open http://localhost:5100 and set the docs folder on the Settings page.

OPTIONS
  Windows:   .\install.ps1 -Port 5200 -DataDir D:\AuraData
  macOS/Linux: ./install.sh --port 5200

  If you change the port, aura-mcp must be told: the installer writes ~/.aura/config.json for you. Otherwise use
  `--url http://localhost:5200` in the MCP command, or set AURA_API_BASE_URL.

WHERE THINGS LIVE
  Database   Windows: C:\ProgramData\Aura\aura.db     macOS/Linux: ~/.local/share/Aura/aura.db
  Logs       next to aura-server / aura-mcp, in a "logs" folder
  Settings   in the web UI (Settings page): docs folder, theme, export/import

macOS NOTE
  Downloaded programs are quarantined by Gatekeeper and are not signed with an Apple Developer ID. install.sh
  clears the quarantine flag and applies an ad-hoc signature. If macOS still refuses, run:
    xattr -dr com.apple.quarantine <folder>

UPGRADE   Unzip the new version and run the installer again. Your data is kept.
UNINSTALL .\uninstall.ps1 or ./uninstall.sh   (your database is left in place)
BACKUP    Settings page > Export to file.
