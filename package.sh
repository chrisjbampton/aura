#!/usr/bin/env bash
# Builds distributable packages: one self-contained zip/tar.gz per platform in ./dist.
#   ./package.sh                      all platforms (win-x64 osx-arm64 osx-x64 linux-x64)
#   ./package.sh osx-arm64 linux-x64  just those
#   SKIP_WEB=1 ./package.sh           reuse the existing Aura.Web/dist
# Works from macOS, Linux and WSL (cross-publishing is fine: .NET builds every target from any host).
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
version="$(tr -d '[:space:]' < "$root/VERSION")"
rids=("$@"); [ ${#rids[@]} -eq 0 ] && rids=(win-x64 osx-arm64 osx-x64 linux-x64)
out="$root/dist"; stage="$root/dist/.stage"
rm -rf "$stage"; mkdir -p "$out" "$stage"

if [ -z "${SKIP_WEB:-}" ]; then
    echo "== Building Aura.Web"
    # Same-origin API URLs: an empty value also overrides any VITE_API_BASE_URL in a local .env file.
    # npm ci (not install) so node_modules always matches the OS doing the build.
    ( cd "$root/Aura.Web" && npm ci --no-audit --no-fund && VITE_API_BASE_URL= npm run build )
fi

for rid in "${rids[@]}"; do
    name="aura-$version-$rid"; pkg="$stage/$name"; exe=""; [[ $rid == win-* ]] && exe=".exe"
    echo "== Publishing $rid"
    mkdir -p "$pkg"
    common=(-c Release -r "$rid" --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true
            -p:Version="$version" -p:DebugType=none --nologo -v q)
    dotnet publish "$root/Aura.Api/Aura.Api.csproj" "${common[@]}" -o "$pkg/server"
    dotnet publish "$root/Aura.Mcp/Aura.Mcp.csproj" "${common[@]}" -o "$pkg/mcp"
    mv "$pkg/server/Aura.Api$exe" "$pkg/server/aura-server$exe"
    mv "$pkg/mcp/Aura.Mcp$exe" "$pkg/mcp/aura-mcp$exe"
    rm -f "$pkg"/server/*.pdb "$pkg"/mcp/*.pdb
    rm -rf "$pkg/server/logs" "$pkg/mcp/logs"; rm -f "$pkg/server/web.config"

    if [[ $rid == win-* ]]; then
        cp "$root"/packaging/install.ps1 "$root"/packaging/uninstall.ps1 "$pkg/"
    else
        cp "$root"/packaging/install.sh "$root"/packaging/uninstall.sh "$pkg/"; chmod +x "$pkg"/*.sh
        chmod +x "$pkg/server/aura-server" "$pkg/mcp/aura-mcp"
    fi
    # Claude Code plugin, wrapped in a one-plugin local marketplace. The installer points its .mcp.json at the
    # installed aura-mcp (an absolute path that only exists once installed) and registers it with `claude`.
    mkdir -p "$pkg/marketplace/.claude-plugin" "$pkg/marketplace/plugins"
    cp "$root/packaging/marketplace.json" "$pkg/marketplace/.claude-plugin/marketplace.json"
    cp -R "$root/plugin" "$pkg/marketplace/plugins/aura"
    sed -i.bak "s/\"version\": \"[^\"]*\"/\"version\": \"$version\"/" "$pkg/marketplace/plugins/aura/.claude-plugin/plugin.json"
    find "$pkg/marketplace" -name '*.bak' -delete
    sed "s/@VERSION@/$version/g; s/@RID@/$rid/g" "$root/packaging/README.txt" > "$pkg/README.txt"

    if [[ $rid == win-* ]]; then
        rm -f "$out/$name.zip"
        if command -v zip >/dev/null; then ( cd "$stage" && zip -qr "$out/$name.zip" "$name" )
        else ( cd "$stage" && python3 -m zipfile -c "$out/$name.zip" "$name" ); fi
        echo "   -> dist/$name.zip"
    else
        tar -C "$stage" -czf "$out/$name.tar.gz" "$name"
        echo "   -> dist/$name.tar.gz"
    fi
done
rm -rf "$stage"
