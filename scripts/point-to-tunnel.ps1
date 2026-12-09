# Points the backend at a public tunnel URL and restarts it.
#
# Usage (from the repo root):
#   powershell -ExecutionPolicy Bypass -File scripts/point-to-tunnel.ps1 -Url https://xxxx.trycloudflare.com

param(
  [Parameter(Mandatory = $true)]
  [string]$Url
)

$ErrorActionPreference = 'Stop'
$Url = $Url.TrimEnd('/')
if ($Url -notmatch '^https?://') { throw "Url must start with https:// (got: $Url)" }

$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root 'server\.env'
$content = Get-Content $envFile -Raw

$content = [regex]::Replace($content, '(?m)^PUBLIC_URL=.*$', "PUBLIC_URL=`"$Url`"")
$content = [regex]::Replace($content, '(?m)^APP_URL=.*$', "APP_URL=`"$Url`"")

$corsLine = [regex]::Match($content, '(?m)^CORS_ORIGINS=.*$').Value
$origins = $corsLine -replace '^CORS_ORIGINS=', '' -replace '"', ''
$list = $origins.Split(',') | ForEach-Object { $_.Trim() } | Where-Object { $_ }
if ($list -notcontains $Url) { $list += $Url }
$content = [regex]::Replace($content, '(?m)^CORS_ORIGINS=.*$', 'CORS_ORIGINS="' + ($list -join ',') + '"')

Set-Content -Path $envFile -Value $content -NoNewline
Write-Host "Updated server/.env -> $Url"

# Restart the API on port 4000.
$conn = Get-NetTCPConnection -LocalPort 4000 -State Listen -ErrorAction SilentlyContinue
if ($conn) {
  $conn | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 2
}
$log = Join-Path $env:TEMP 'sathi-server.log'
Start-Process -FilePath 'node' -ArgumentList 'dist/index.js' `
  -WorkingDirectory (Join-Path $root 'server') -WindowStyle Hidden `
  -RedirectStandardOutput $log -RedirectStandardError "$log.err"

for ($i = 0; $i -lt 20; $i++) {
  Start-Sleep -Seconds 1
  try {
    $health = Invoke-RestMethod -Uri "$Url/api/health" -TimeoutSec 10
    if ($health.ok) { Write-Host "API is live at $Url/api/health"; exit 0 }
  } catch { }
}

Write-Host 'Server did not answer through the tunnel. Check the tunnel process and' $log
exit 1
