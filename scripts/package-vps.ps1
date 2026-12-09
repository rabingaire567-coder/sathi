# Creates a small source archive for uploading to a VPS.
#
# Usage (from the repo root):
#   powershell -ExecutionPolicy Bypass -File scripts/package-vps.ps1
#
# Output: release/sathi-vps.tar.gz
# Upload with:
#   scp release/sathi-vps.tar.gz root@YOUR_SERVER_IP:/opt/

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$release = Join-Path $root 'release'
New-Item -ItemType Directory -Force -Path $release | Out-Null
$output = Join-Path $release 'sathi-vps.tar.gz'
if (Test-Path $output) { Remove-Item $output -Force }

Write-Host 'Packaging source (excluding node_modules, Android build, APKs and secrets)...'
tar -czf $output `
  --exclude=node_modules `
  --exclude=web/node_modules `
  --exclude=web/android `
  --exclude=web/ios `
  --exclude=web/dist `
  --exclude=server/dist `
  --exclude=release `
  --exclude=.git `
  --exclude=.env `
  --exclude=deploy/.env `
  --exclude=server/prisma/dev.db `
  --exclude='*.log' `
  --exclude='*.apk' `
  --exclude='*.aab' `
  --exclude='*.keystore' `
  .

if ($LASTEXITCODE -ne 0) { throw 'tar failed' }

$size = [math]::Round((Get-Item $output).Length / 1MB, 1)
Write-Host "Created $output ($size MB)"
Write-Host ''
Write-Host 'Upload it with:'
Write-Host "  scp `"$output`" root@YOUR_SERVER_IP:/opt/"
