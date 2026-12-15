# Stops the local Sathi API, web dev server, tunnel, and keep-alive watchdog.
#
# Run from anywhere:
#   powershell -ExecutionPolicy Bypass -File "C:\Users\Rabin Gaire\OneDrive\Documents\Default Project\sathi\scripts\stop-local.ps1"

$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot

Write-Host ''
Write-Host 'Stopping Sathi local services...' -ForegroundColor Cyan

$ports = 4000, 5173
$processIds = @()
foreach ($port in $ports) {
  $connections = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  foreach ($connection in $connections) {
    $processIds += $connection.OwningProcess
  }
}
$processIds = $processIds | Sort-Object -Unique

foreach ($processId in $processIds) {
  if ($processId -and $processId -ne $PID) {
    Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue
    Write-Host "  stopped PID $processId" -ForegroundColor DarkGray
  }
}

# Stop any localtunnel process left over from local tunnel development.
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -match 'localtunnel' } |
  ForEach-Object {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    Write-Host "  stopped tunnel PID $($_.ProcessId)" -ForegroundColor DarkGray
  }

# The watchdog would restart the API/tunnel within five minutes.
$task = Get-ScheduledTask -TaskName 'Sathi Demo Keep Alive' -ErrorAction SilentlyContinue
if ($task -and $task.State -ne 'Disabled') {
  Disable-ScheduledTask -TaskName 'Sathi Demo Keep Alive' | Out-Null
  Write-Host '  disabled the keep-alive watchdog' -ForegroundColor DarkGray
}

Write-Host ''
Write-Host 'Sathi is stopped.' -ForegroundColor Green
Write-Host 'Start it again with: scripts\start-local.ps1' -ForegroundColor DarkGray
Write-Host ''
