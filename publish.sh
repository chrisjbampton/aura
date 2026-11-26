#!/bin/bash
set -e
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
publish_dir="$HOME/mcp-build/mcp-aura"

# Restore for linux-x64 first: obj/ is shared with the Windows build, so the assets file is
# usually for win-x64 and `dotnet clean` fails with NETSDK1064.
dotnet restore "$script_dir/Aura.Mcp/Aura.Mcp.csproj" -r linux-x64 --nologo -v q
dotnet publish "$script_dir/Aura.Mcp/Aura.Mcp.csproj" \
    --configuration Release \
    --runtime linux-x64 \
    --self-contained false \
    --output "$publish_dir"

echo "Published to $publish_dir"
