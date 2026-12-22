#!/usr/bin/env bash
# Installs Aura for the current user: copies it to ~/.aura/app and runs aura-server in the background
# (macOS LaunchAgent, or a systemd user service on Linux). No sudo needed.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
port=5100
while [ $# -gt 0 ]; do case "$1" in --port) port="$2"; shift 2;; *) echo "Unknown option $1"; exit 1;; esac; done

[ -x "$here/server/aura-server" ] || { echo "Run this from the unpacked Aura folder (server/aura-server not found)."; exit 1; }
app="$HOME/.aura/app"; logs="$HOME/.aura/logs"; url="http://localhost:$port"
mkdir -p "$app" "$logs"

stop_service() {
    if [ "$(uname)" = Darwin ]; then
        launchctl bootout "gui/$(id -u)/com.aura.server" 2>/dev/null || true
    else
        systemctl --user stop aura.service 2>/dev/null || true
    fi
}
stop_service
rm -rf "$app/server" "$app/mcp"
cp -R "$here/server" "$here/mcp" "$app/"
chmod +x "$app/server/aura-server" "$app/mcp/aura-mcp"

if [ "$(uname)" = Darwin ]; then
    # Unsigned downloads are blocked by Gatekeeper, and Apple Silicon refuses unsigned code entirely.
    xattr -dr com.apple.quarantine "$app" 2>/dev/null || true
    codesign --force --sign - "$app/server/aura-server" "$app/mcp/aura-mcp" 2>/dev/null \
        || echo "warning: could not ad-hoc sign the binaries; if macOS refuses to start them, see README.txt"
fi

# Port and bind address: written next to the server (appsettings.json is read from its folder).
python3 - "$app/server/appsettings.json" "$url" <<'PY' 2>/dev/null || sed -i.bak "s#\"Urls\": \"[^\"]*\"#\"Urls\": \"$url\"#" "$app/server/appsettings.json"
import json, sys
p, url = sys.argv[1], sys.argv[2]
d = json.load(open(p)); d["Urls"] = url; json.dump(d, open(p, "w"), indent=2)
PY

if [ "$port" != 5100 ]; then
    mkdir -p "$HOME/.aura"; printf '{ "apiBaseUrl": "%s" }\n' "$url" > "$HOME/.aura/config.json"
fi

if [ "$(uname)" = Darwin ]; then
    plist="$HOME/Library/LaunchAgents/com.aura.server.plist"
    mkdir -p "$(dirname "$plist")"
    cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.aura.server</string>
  <key>ProgramArguments</key><array><string>$app/server/aura-server</string></array>
  <key>WorkingDirectory</key><string>$app/server</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$logs/server.out.log</string>
  <key>StandardErrorPath</key><string>$logs/server.err.log</string>
</dict></plist>
PLIST
    launchctl bootstrap "gui/$(id -u)" "$plist"
else
    unit="$HOME/.config/systemd/user/aura.service"
    mkdir -p "$(dirname "$unit")"
    cat > "$unit" <<UNIT
[Unit]
Description=Aura (graph of work)
[Service]
WorkingDirectory=$app/server
ExecStart=$app/server/aura-server
Restart=on-failure
[Install]
WantedBy=default.target
UNIT
    systemctl --user daemon-reload
    systemctl --user enable --now aura.service
fi

# Claude Code plugin: skills plus the MCP server. Its .mcp.json and hooks must name the installed aura-mcp by absolute path.
market="$HOME/.aura/marketplace"
rm -rf "$market"; cp -R "$here/marketplace" "$market"
printf '{ "mcpServers": { "aura": { "command": "%s", "args": [] } } }\n' "$app/mcp/aura-mcp" > "$market/plugins/aura/.mcp.json"
# Its hooks run the same executable.
sed -i.bak "s#\"command\": \"aura-mcp\"#\"command\": \"$app/mcp/aura-mcp\"#g" "$market/plugins/aura/hooks/hooks.json"
rm -f "$market/plugins/aura/hooks/hooks.json.bak"

echo
echo "Aura is running at $url"
echo "Database: ~/.local/share/Aura/aura.db"
echo
if command -v claude >/dev/null 2>&1; then
    claude plugin marketplace add "$market" >/dev/null 2>&1 || claude plugin marketplace update aura-local >/dev/null 2>&1 || true
    if claude plugin install aura@aura-local >/dev/null 2>&1 || claude plugin update aura@aura-local >/dev/null 2>&1; then
        echo "Claude Code plugin installed. Restart Claude Code, then try /aura:workitem."
    else
        echo "Could not install the Claude Code plugin automatically. Run:"
        echo "  claude plugin marketplace add \"$market\""
        echo "  claude plugin install aura@aura-local"
    fi
else
    echo "Claude Code was not found on PATH. When it is installed, add the Aura plugin with:"
    echo "  claude plugin marketplace add \"$market\""
    echo "  claude plugin install aura@aura-local"
fi
