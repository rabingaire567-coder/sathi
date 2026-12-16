# Builds the Android APK/AAB against a public HTTPS API URL.
#
# Usage (from the repo root):
#   powershell -ExecutionPolicy Bypass -File scripts/build-online-apk.ps1 -ApiUrl https://xxxx.trycloudflare.com
#
# Produces:
#   release/sathi-$Version-online.apk
#   release/sathi-$Version-online.aab
#   Sathi-$Version.apk in the repo root and on the Desktop

param(
  [Parameter(Mandatory = $true)]
  [string]$ApiUrl,
  [string]$Version = '1.3.0'
)

$ErrorActionPreference = 'Stop'
$ApiUrl = $ApiUrl.TrimEnd('/')
if ($ApiUrl -notmatch '^https://') { throw "ApiUrl must be https:// (got: $ApiUrl)" }
if ($ApiUrl -notmatch '/api$') { $ApiUrl = "$ApiUrl/api" }

$root = Split-Path -Parent $PSScriptRoot
$web = Join-Path $root 'web'
$android = Join-Path $web 'android'

Write-Host "Building Sathi against $ApiUrl"

Push-Location $root
try {
  $env:VITE_NATIVE_API_URL = $ApiUrl
  & npm run build -w web
  if ($LASTEXITCODE -ne 0) { throw 'web build failed' }

  Push-Location $web
  & npx cap sync android
  if ($LASTEXITCODE -ne 0) { throw 'cap sync failed' }
  Pop-Location
} finally {
  Pop-Location
}

# Android toolchain (installed by the project setup).
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = "$env:LOCALAPPDATA\Android\jdk21\jdk-21.0.13.1+2" }
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk" }
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$gradlew = Join-Path $android 'gradlew.bat'
$log = Join-Path $env:TEMP 'sathi-gradle.log'

function Clear-Path($path) {
  for ($i = 0; $i -lt 8; $i++) {
    if (-not (Test-Path $path)) { return }
    Remove-Item $path -Recurse -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 600
  }
}

$built = $false

# OneDrive can turn project files into cloud-only placeholders. Gradle cannot
# hash those ("not a regular file"), so hydrate every placeholder before it
# scans the Android project. Reading and rewriting the bytes forces a download.
function Repair-OneDrivePlaceholders($rootPath) {
  $files = Get-ChildItem -Recurse -File $rootPath -ErrorAction SilentlyContinue |
    Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint }
  foreach ($file in $files) {
    try {
      $bytes = [IO.File]::ReadAllBytes($file.FullName)
      [IO.File]::WriteAllBytes($file.FullName, $bytes)
    } catch {
      Write-Warning "Could not hydrate $($file.FullName): $($_.Exception.Message)"
    }
  }
}

for ($attempt = 1; $attempt -le 5 -and -not $built; $attempt++) {
  Clear-Path (Join-Path $android 'app\build\outputs\apk\debug')
  Clear-Path (Join-Path $android 'app\build\outputs\apk\release')
  Clear-Path (Join-Path $android 'app\build\outputs\bundle\release')
  Clear-Path (Join-Path $android 'app\build\intermediates\incremental\packageDebug')
  Clear-Path (Join-Path $android 'app\build\intermediates\incremental\packageRelease')
  Repair-OneDrivePlaceholders $android

  Push-Location $android
  # Gradle writes progress to stderr, and $ErrorActionPreference = 'Stop' would
  # abort the loop on that harmless output. Keep the exit code instead.
  $previousEap = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & $gradlew assembleDebug assembleRelease bundleRelease --no-daemon *> $log
  $gradleExit = $LASTEXITCODE
  $ErrorActionPreference = $previousEap
  Pop-Location
  if ($gradleExit -eq 0 -and (Select-String -Path $log -Pattern 'BUILD SUCCESSFUL' -Quiet)) { $built = $true }
  else { Write-Host "Gradle attempt $attempt failed (exit $gradleExit), retrying..."; Start-Sleep -Seconds 4 }
}
if (-not $built) { throw "Gradle build failed. See $log" }

$release = Join-Path $root 'release'
Copy-Item (Join-Path $android 'app\build\outputs\apk\debug\app-debug.apk') (Join-Path $release "sathi-$Version-online-debug.apk") -Force
Copy-Item (Join-Path $android 'app\build\outputs\apk\release\app-release.apk') (Join-Path $release "sathi-$Version-online.apk") -Force
Copy-Item (Join-Path $android 'app\build\outputs\bundle\release\app-release.aab') (Join-Path $release "sathi-$Version-online.aab") -Force

# Handy copies for sharing.
Copy-Item (Join-Path $release "sathi-$Version-online.apk") (Join-Path $root "Sathi-$Version.apk") -Force
$desktop = [Environment]::GetFolderPath('Desktop')
if ($desktop) { Copy-Item (Join-Path $release "sathi-$Version-online.apk") (Join-Path $desktop "Sathi-$Version.apk") -Force }

Get-FileHash (Join-Path $release "sathi-$Version-online.apk") -Algorithm SHA256 |
  ForEach-Object { Write-Host "APK ready: $($_.Hash.ToLower())  $ApiUrl" }
