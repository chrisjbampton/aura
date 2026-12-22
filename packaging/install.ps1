#requires -RunAsAdministrator
<#
.SYNOPSIS  Installs Aura as a Windows service and tells you how to register the MCP server with Claude.
.PARAMETER Port     Port for the web UI/API (default 5100). Only listens on localhost.
.PARAMETER DataDir  Where the database lives (default C:\ProgramData\Aura).
#>
param(
    [int]$Port = 5100,
    [string]$InstallDir = (Join-Path $env:ProgramFiles 'Aura'),
    [string]$DataDir = (Join-Path $env:ProgramData 'Aura')
)
$ErrorActionPreference = 'Stop'
$serviceName = 'AuraServer'
$here = $PSScriptRoot
if (-not (Test-Path "$here\server\aura-server.exe")) { throw "Run this from the unzipped Aura folder (server\aura-server.exe not found)." }

# A Windows service cannot be replaced while running, and neither can aura-mcp while Claude has it open.
$svc = Get-Service -Name $serviceName -ErrorAction SilentlyContinue
if ($svc -and $svc.Status -ne 'Stopped') { Write-Host "Stopping $serviceName..."; Stop-Service $serviceName; $svc.WaitForStatus('Stopped', '00:00:30') }

Write-Host "Copying files to $InstallDir..."
New-Item -ItemType Directory -Force -Path $InstallDir, $DataDir | Out-Null
try {
    Copy-Item "$here\server" $InstallDir -Recurse -Force
    Copy-Item "$here\mcp" $InstallDir -Recurse -Force
} catch {
    throw "Could not copy files (is Claude running aura-mcp? Close Claude Code sessions and retry). $_"
}

# Point the service at an absolute database path: a service does not run as you, so %LOCALAPPDATA% would differ.
$settingsPath = Join-Path $InstallDir 'server\appsettings.json'
$settings = Get-Content $settingsPath -Raw | ConvertFrom-Json
$settings.Database.Path = (Join-Path $DataDir 'aura.db')
$settings.Urls = "http://localhost:$Port"
$settings | ConvertTo-Json -Depth 10 | Set-Content $settingsPath -Encoding UTF8

$exe = Join-Path $InstallDir 'server\aura-server.exe'
if (-not $svc) {
    New-Service -Name $serviceName -BinaryPathName "`"$exe`"" -DisplayName 'Aura' `
        -Description 'Aura: a graph of work (web UI, API and SQLite database)' -StartupType Automatic | Out-Null
}
Start-Service $serviceName

# Non-default port: tell aura-mcp (which runs as the logged-in user, not as the service) where to look.
$url = "http://localhost:$Port"
if ($Port -ne 5100) {
    $cfgDir = Join-Path $env:USERPROFILE '.aura'
    New-Item -ItemType Directory -Force -Path $cfgDir | Out-Null
    (@{ apiBaseUrl = $url } | ConvertTo-Json) | Set-Content (Join-Path $cfgDir 'config.json') -Encoding UTF8
}

$mcp = Join-Path $InstallDir 'mcp\aura-mcp.exe'

# Claude Code plugin (skills + the MCP server). It goes in the user's profile, and its .mcp.json must name the
# installed aura-mcp by absolute path. Note: when run from an elevated prompt as a different admin account, this is
# that account's profile; if so, run the two `claude plugin` commands below as the account that uses Claude Code.
$market = Join-Path $env:USERPROFILE '.aura\marketplace'
if (Test-Path $market) { Remove-Item $market -Recurse -Force }
Copy-Item "$here\marketplace" $market -Recurse
$mcpJson = @{ mcpServers = @{ aura = @{ command = $mcp; args = @() } } } | ConvertTo-Json -Depth 5
# No BOM: Claude Code ignores the server if the file has one, and PowerShell 5.1's `-Encoding UTF8` adds it.
[IO.File]::WriteAllText((Join-Path $market 'plugins\aura\.mcp.json'), $mcpJson)
# Its hooks run the same executable.
$hooksPath = Join-Path $market 'plugins\aura\hooks\hooks.json'
$hooks = [IO.File]::ReadAllText($hooksPath).Replace('"command": "aura-mcp"', '"command": ' + (ConvertTo-Json $mcp))
[IO.File]::WriteAllText($hooksPath, $hooks)

Write-Host ""
Write-Host "Aura is running at $url" -ForegroundColor Green
Write-Host "Database: $(Join-Path $DataDir 'aura.db')"
Write-Host ""
$installed = $false
if (Get-Command claude -ErrorAction SilentlyContinue) {
    # Each step is a no-op when already done (and exits 0), so run them all: `install` alone leaves an existing
    # install on its old version. `update` only moves to a different plugin.json version, hence publish.ps1's bump.
    claude plugin marketplace add $market 2>&1 | Out-Null
    claude plugin marketplace update aura-local 2>&1 | Out-Null
    claude plugin install aura@aura-local 2>&1 | Out-Null
    if ($LASTEXITCODE -eq 0) { claude plugin update aura@aura-local 2>&1 | Out-Host }
    $installed = ($LASTEXITCODE -eq 0)
}
if ($installed) {
    Write-Host "Claude Code plugin installed. Restart Claude Code, then try /aura:workitem."
} else {
    Write-Host "Add the Aura plugin to Claude Code (run as the user who uses it):"
    Write-Host "  claude plugin marketplace add `"$market`""
    Write-Host "  claude plugin install aura@aura-local"
}
