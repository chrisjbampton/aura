#requires -RunAsAdministrator
<#
.SYNOPSIS  Builds Aura from this source tree and installs it on this machine as a Windows service.
.DESCRIPTION
    Orchestration only. package.sh builds the same win-x64 package that CI releases, and that package's
    install.ps1 installs it (AuraServer service, starts on boot, plus the Claude Code plugin).
    Build steps belong in package.sh and install steps in packaging\install.ps1, not here.
    Needs Git for Windows, Python 3 or zip, Node.js and the .NET 10 SDK. Run it again to upgrade.
.PARAMETER Port  Port for the web UI/API (default 5100).
#>
param([int]$Port = 5100)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

# Git Bash by full path: a bare 'bash' resolves to WSL's launcher in System32.
$bash = Join-Path $env:ProgramFiles 'Git\bin\bash.exe'
if (-not (Test-Path $bash)) { throw "Git Bash not found at $bash. Install Git for Windows." }

# Fail before the slow build if something other than the installed service holds the port.
$servicePid = (Get-CimInstance Win32_Service -Filter "Name='AuraServer'").ProcessId
$blocker = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
    Where-Object { $_.OwningProcess -ne $servicePid } | Select-Object -First 1
if ($blocker) {
    $name = (Get-Process -Id $blocker.OwningProcess).ProcessName
    throw "Port $Port is in use by $name (process $($blocker.OwningProcess)). Stop it, or pass -Port."
}

# Every deploy gets a new patch version: Claude Code only replaces its cached copy of the plugin when the version
# changes. VERSION is the single source (package.sh stamps it into the build and the plugin); the source plugin.json
# is kept in step so the tree never shows two versions. Reverted if the build fails; commit it after a good deploy.
$versionFile = Join-Path $root 'VERSION'
$pluginJson = Join-Path $root 'plugin\.claude-plugin\plugin.json'
$oldVersion = (Get-Content $versionFile -Raw).Trim()
$parts = $oldVersion.Split('.')
$version = "$($parts[0]).$($parts[1]).$([int]$parts[2] + 1)"
$oldPlugin = [IO.File]::ReadAllText($pluginJson)
function Set-AuraVersion([string]$v, [string]$plugin) {
    [IO.File]::WriteAllText($versionFile, "$v`n")
    [IO.File]::WriteAllText($pluginJson, $plugin)
}
Set-AuraVersion $version ($oldPlugin -replace '"version": "[^"]*"', "`"version`": `"$version`"")
Write-Host "Aura $oldVersion -> $version"

Push-Location $root
try {
    & $bash ./package.sh win-x64
    if ($LASTEXITCODE -ne 0) { throw "package.sh failed (exit code $LASTEXITCODE)" }
} catch {
    Set-AuraVersion $oldVersion $oldPlugin
    throw
} finally {
    Pop-Location
}

$name = "aura-$version-win-x64"
$unpacked = Join-Path $root 'dist\install'
if (Test-Path $unpacked) { Remove-Item $unpacked -Recurse -Force }
Expand-Archive (Join-Path $root "dist\$name.zip") -DestinationPath $unpacked

& (Join-Path $unpacked "$name\install.ps1") -Port $Port

Write-Host ""
Write-Host "Deployed Aura $version. Commit VERSION and plugin\.claude-plugin\plugin.json." -ForegroundColor Green
