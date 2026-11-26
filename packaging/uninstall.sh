#!/usr/bin/env bash
set -euo pipefail
if [ "$(uname)" = Darwin ]; then
    launchctl bootout "gui/$(id -u)/com.aura.server" 2>/dev/null || true
    rm -f "$HOME/Library/LaunchAgents/com.aura.server.plist"
else
    systemctl --user disable --now aura.service 2>/dev/null || true
    rm -f "$HOME/.config/systemd/user/aura.service"
fi
command -v claude >/dev/null 2>&1 && { claude plugin uninstall aura@aura-local >/dev/null 2>&1 || true; claude plugin marketplace remove aura-local >/dev/null 2>&1 || true; }
rm -rf "$HOME/.aura/app" "$HOME/.aura/marketplace"
echo "Aura removed. Your database (~/.local/share/Aura/aura.db) was left in place."
