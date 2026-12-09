# Keeps the Sathi demo online.
#
# Started every 5 minutes by the "Sathi Demo Keep Alive" scheduled task.
# - restarts the API if http://localhost:4000/api/health is not answering
# - restarts the localtunnel client if the public URL is not answering
#
# The tunnel uses the fixed subdomain sathidemo.loca.lt so the installed APK
# keeps working without a rebuild.

$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$server = Join-Path $root 'server'
$logDir = Join-Path $env:TEMP 'opencode'
$publicUrl = 'https://sathidemo.loca.lt'
$client = Join-Path $root 'node_modules\localtunnel\bin\lt.js'

New-Item -ItemType Directory -Force $logDir | Out-Null

function Test-LocalApi {
  try {
    $r = Invoke-RestMethod 'http://localhost:4000/api/health' -TimeoutSec 5
    return ($r.ok -eq $true)
  } catch {
    return $false
  }
}

function Test-PublicApi {
  try {
    # localtunnel answers plain requests with an interstitial/408 unless this
    # header is present. Without it this check fails every run and the tunnel
    # gets needlessly restarted (and the fixed subdomain can be lost).
    $r = Invoke-RestMethod "$publicUrl/api/health" -TimeoutSec 20 -Headers @{
      'bypass-tunnel-reminder' = 'true'
      'User-Agent'             = 'SathiKeepAlive/1.0'
    }
    return ($r.ok -eq $true)
  } catch {
    return $false
  }
}

if (-not (Test-LocalApi)) {
  Get-NetTCPConnection -LocalPort 4000 -State Listen |
    ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
  Start-Sleep -Seconds 2
  Start-Process -FilePath 'C:\Program Files\nodejs\node.exe' `
    -ArgumentList 'dist/index.js' `
    -WorkingDirectory $server `
    -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logDir 'sathi-server.log') `
    -RedirectStandardError (Join-Path $logDir 'sathi-server.log.err')
  Start-Sleep -Seconds 5
}

if (-not (Test-PublicApi)) {
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
    Where-Object { $_.CommandLine -like '*localtunnel*bin*lt.js*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }

  # localtunnel keeps a subdomain reserved for a short time after the client
  # disconnects. Waiting lets us reclaim the same name, which the APK depends on.
  Start-Sleep -Seconds 20

  $log = Join-Path $logDir 'localtunnel.log'
  Remove-Item $log -ErrorAction SilentlyContinue
  Start-Process -FilePath 'C:\Program Files\nodejs\node.exe' `
    -ArgumentList @("`"$client`"", '--port', '4000', '--subdomain', 'sathidemo') `
    -WorkingDirectory $root `
    -WindowStyle Hidden `
    -RedirectStandardOutput $log `
    -RedirectStandardError (Join-Path $logDir 'localtunnel.log.err')

  Start-Sleep -Seconds 8

  # If the requested name was not granted, leave it; the next run will retry.
  $granted = Select-String -Path $log -Pattern 'your url is: (https://\S+)' |
    Select-Object -First 1
  if ($granted -and $granted.Matches[0].Groups[1].Value -ne $publicUrl) {
    Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
      Where-Object { $_.CommandLine -like '*localtunnel*bin*lt.js*' } |
      ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
  }
}
