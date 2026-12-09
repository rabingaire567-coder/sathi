# Starts the local Sathi API and web app.
#
# Normal use:
#   powershell -ExecutionPolicy Bypass -File "C:\Users\Rabin Gaire\OneDrive\Documents\Default Project\sathi\scripts\start-local.ps1"
#
# Rebuild the backend first:
#   ... start-local.ps1 -Build
#
# Then open:
#   http://localhost:5173
#   http://localhost:5173/mobile-preview.html   (phone-sized preview)

param(
  [switch]$Build
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$server = Join-Path $root 'server'
$logDir = Join-Path $env:TEMP 'opencode'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

function Test-Port([int]$Port) {
  return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

Write-Host ''
Write-Host 'Starting Sathi locally...' -ForegroundColor Cyan

if ($Build -or -not (Test-Path (Join-Path $server 'dist\index.js'))) {
  Write-Host '  building the API...' -ForegroundColor DarkGray
  Push-Location $root
  try {
    & npm run build -w server
    if ($LASTEXITCODE -ne 0) { throw 'API build failed' }
  } finally {
    Pop-Location
  }
}

if (-not (Test-Port 4000)) {
  Start-Process 'C:\Program Files\nodejs\node.exe' `
    -ArgumentList 'dist/index.js' `
    -WorkingDirectory $server `
    -RedirectStandardOutput (Join-Path $logDir 'sathi-server.log') `
    -RedirectStandardError (Join-Path $logDir 'sathi-server.err.log') `
    -WindowStyle Hidden
  Write-Host '  API starting on port 4000' -ForegroundColor DarkGray
} else {
  Write-Host '  API already running on port 4000' -ForegroundColor DarkGray
}

if (-not (Test-Port 5173)) {
  Start-Process 'C:\Program Files\nodejs\npm.cmd' `
    -ArgumentList @('run', 'dev', '-w', 'web', '--', '--host', '0.0.0.0', '--port', '5173') `
    -WorkingDirectory $root `
    -RedirectStandardOutput (Join-Path $logDir 'sathi-web.log') `
    -RedirectStandardError (Join-Path $logDir 'sathi-web.err.log') `
    -WindowStyle Hidden
  Write-Host '  web app starting on port 5173' -ForegroundColor DarkGray
} else {
  Write-Host '  web app already running on port 5173' -ForegroundColor DarkGray
}

Start-Sleep -Seconds 10

Write-Host ''
try {
  $health = Invoke-RestMethod 'http://localhost:4000/api/health' -TimeoutSec 15
  Write-Host "  API health: OK (v$($health.version), $($health.database))" -ForegroundColor Green
} catch {
  Write-Host '  API health: not responding yet. Check the log below.' -ForegroundColor Yellow
  Write-Host "  $(Join-Path $logDir 'sathi-server.err.log')" -ForegroundColor DarkGray
}

if (Test-Port 5173) {
  Write-Host '  Web app:    OK' -ForegroundColor Green
} else {
  Write-Host '  Web app:    not responding yet. Check the log below.' -ForegroundColor Yellow
  Write-Host "  $(Join-Path $logDir 'sathi-web.err.log')" -ForegroundColor DarkGray
}

Write-Host ''
Write-Host 'Open:' -ForegroundColor Cyan
Write-Host '  http://localhost:5173'
Write-Host '  http://localhost:5173/mobile-preview.html'
Write-Host ''
Write-Host 'Stop with: scripts\stop-local.ps1' -ForegroundColor DarkGray
Write-Host ''
