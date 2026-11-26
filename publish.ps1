$ErrorActionPreference = "Stop"

$serviceName = "AuraApi"
$root = $PSScriptRoot

Write-Host "Stopping $serviceName service..."
$svc = Get-Service -Name $serviceName -ErrorAction SilentlyContinue
if ($svc -and $svc.Status -eq "Running") {
    Stop-Service -Name $serviceName
    $svc.WaitForStatus("Stopped", "00:00:30")
    Write-Host "  Stopped."
} else {
    Write-Host "  Not running, skipping."
}

Write-Host "Building Aura.Web..."
Push-Location "$root\Aura.Web"
npm install
npm run build
if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }
Pop-Location
Write-Host "  Done."

Write-Host "Publishing Aura.Api..."
if (Test-Path "C:\dev\mcp-build\aura-service") { Remove-Item "C:\dev\mcp-build\aura-service\*" -Recurse -Force }
dotnet clean "$root\Aura.Api\Aura.Api.csproj" --configuration Release --nologo -v q
dotnet publish "$root\Aura.Api\Aura.Api.csproj" -r win-x64 --self-contained -o "C:\dev\mcp-build\aura-service" --nologo
Write-Host "  Done."

Write-Host "Publishing Aura.Mcp..."
if (Test-Path "C:\dev\mcp-build\mcp-aura") { Remove-Item "C:\dev\mcp-build\mcp-aura\*" -Recurse -Force }
dotnet clean "$root\Aura.Mcp\Aura.Mcp.csproj" --configuration Release --nologo -v q
dotnet publish "$root\Aura.Mcp\Aura.Mcp.csproj" -o "C:\dev\mcp-build\mcp-aura" --nologo
Write-Host "  Done."

Write-Host "Starting $serviceName service..."
Start-Service -Name $serviceName
Write-Host "  Started."

Write-Host "Publish complete."
