# Starts a public HTTPS tunnel to the local Sathi API and prints the URL.
#
# Usage (from the repo root):
#   powershell -ExecutionPolicy Bypass -File scripts/start-tunnel.ps1
#
# Leave the window open. The tunnel only works while this PC is running the
# backend (npm start in sathi/) and this cloudflared process.

$ErrorActionPreference = 'Stop'

$toolDir = Join-Path $env:LOCALAPPDATA 'SathiTools'
$exe = Join-Path $toolDir 'cloudflared.exe'
$log = Join-Path $toolDir 'tunnel.log'

New-Item -ItemType Directory -Force $toolDir | Out-Null

if (-not (Test-Path $exe)) {
  Write-Host 'Downloading cloudflared (one time, ~55 MB)...'
  Invoke-WebRequest -UseBasicParsing `
    -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' `
    -OutFile $exe
}

Get-Process cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2
Remove-Item $log -ErrorAction SilentlyContinue

Write-Host 'Opening tunnel to http://localhost:4000 ...'
Start-Process -FilePath $exe `
  -ArgumentList 'tunnel', '--url', 'http://localhost:4000', '--no-autoupdate', '--logfile', 'tunnel.log', '--loglevel', 'info' `
  -WorkingDirectory $toolDir -WindowStyle Hidden

$url = $null
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Seconds 1
  if (Test-Path $log) {
    $match = Select-String -Path $log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1
    if ($match) {
      $url = [regex]::Match($match.Line, 'https://[a-z0-9-]+\.trycloudflare\.com').Value
      break
    }
  }
}

if (-not $url) {
  Write-Host 'Could not read the tunnel URL. See' $log
  exit 1
}

Write-Host ''
Write-Host 'Public API:' $url
Write-Host ''
Write-Host 'Next steps:'
Write-Host '  1. Point the backend at the new URL:'
Write-Host "       powershell -ExecutionPolicy Bypass -File scripts/point-to-tunnel.ps1 -Url $url"
Write-Host '  2. Rebuild the Android APK against it:'
Write-Host "       powershell -ExecutionPolicy Bypass -File scripts/build-online-apk.ps1 -ApiUrl $url"
Write-Host ''
Write-Host 'Keep this PC awake and this process running while the app is in use.'
