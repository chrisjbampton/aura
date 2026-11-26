#requires -RunAsAdministrator
param([string]$InstallDir = (Join-Path $env:ProgramFiles 'Aura'))
$ErrorActionPreference = 'Stop'
$svc = Get-Service -Name 'AuraServer' -ErrorAction SilentlyContinue
if ($svc) {
    if ($svc.Status -ne 'Stopped') { Stop-Service 'AuraServer'; $svc.WaitForStatus('Stopped', '00:00:30') }
    sc.exe delete AuraServer | Out-Null
}
if (Test-Path $InstallDir) { Remove-Item $InstallDir -Recurse -Force }
Write-Host "Aura removed. Your database in $(Join-Path $env:ProgramData 'Aura') was left in place."
if (Get-Command claude -ErrorAction SilentlyContinue) {
    claude plugin uninstall aura@aura-local 2>&1 | Out-Null
    claude plugin marketplace remove aura-local 2>&1 | Out-Null
}
Remove-Item (Join-Path $env:USERPROFILE '.aura\marketplace') -Recurse -Force -ErrorAction SilentlyContinue
