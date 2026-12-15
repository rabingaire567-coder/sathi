# Quick terminal smoke test for the Sathi API.
#
# Run from the repository root:
#   powershell -ExecutionPolicy Bypass -File scripts/test-api.ps1
#
# Test another account or server:
#   powershell -ExecutionPolicy Bypass -File scripts/test-api.ps1 `
#     -BaseUrl http://localhost:4000/api `
#     -Email $env:SATHI_ADMIN_EMAIL -Password $env:SATHI_ADMIN_PASSWORD
#
# Add -CreatePost to publish a real test post.

param(
  [string]$BaseUrl = 'http://localhost:4000/api',
  [string]$Email = $env:SATHI_TEST_EMAIL,
  [string]$Password = $env:SATHI_TEST_PASSWORD,
  [switch]$CreatePost
)

$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')

function Pass($name, $detail = '') {
  Write-Host ("  [OK] {0,-22} {1}" -f $name, $detail) -ForegroundColor Green
}

function Fail($name, $message) {
  Write-Host ("  [FAIL] {0,-20} {1}" -f $name, $message) -ForegroundColor Red
}

Write-Host ''
Write-Host "Sathi API test: $BaseUrl" -ForegroundColor Cyan
Write-Host ('-' * 60)

try {
  $health = Invoke-RestMethod "$BaseUrl/health" -TimeoutSec 20
  Pass 'health' "v$($health.version), $($health.database), payments=$($health.payments)"
} catch {
  Fail 'health' $_.Exception.Message
  throw
}

try {
  $body = @{ email = $Email; password = $Password } | ConvertTo-Json
  $login = Invoke-RestMethod "$BaseUrl/auth/login" -Method Post `
    -ContentType 'application/json' -Body $body -TimeoutSec 20
  Pass 'login' "$($login.user.name) (@$($login.user.handle))"
} catch {
  Fail 'login' $_.Exception.Message
  throw
}

$headers = @{ Authorization = "Bearer $($login.token)" }

try {
  $me = Invoke-RestMethod "$BaseUrl/auth/me" -Headers $headers -TimeoutSec 20
  Pass 'auth/me' "notifications=$($me.badges.notifications) messages=$($me.badges.messages)"
} catch {
  Fail 'auth/me' $_.Exception.Message
}

try {
  $feed = Invoke-RestMethod "$BaseUrl/feed?limit=3" -Headers $headers -TimeoutSec 20
  Pass 'feed' "$($feed.posts.Count) posts, total=$($feed.total)"
} catch {
  Fail 'feed' $_.Exception.Message
}

try {
  $notifications = Invoke-RestMethod "$BaseUrl/notifications" -Headers $headers -TimeoutSec 20
  $count = if ($notifications.notifications) { $notifications.notifications.Count } else { 0 }
  Pass 'notifications' "$count items"
} catch {
  Fail 'notifications' $_.Exception.Message
}

try {
  $config = Invoke-RestMethod "$BaseUrl/coins/config" -TimeoutSec 20
  Pass 'coins/config' "provider=$($config.provider), packages=$($config.packages.Count)"
} catch {
  Fail 'coins/config' $_.Exception.Message
}

if ($CreatePost) {
  try {
    $postBody = @{
      type = 'post'
      content = "Terminal test post $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') #Sathi"
      visibility = 'public'
    } | ConvertTo-Json
    $created = Invoke-RestMethod "$BaseUrl/posts" -Method Post -Headers $headers `
      -ContentType 'application/json' -Body $postBody -TimeoutSec 20
    Pass 'create post' $created.post.id
  } catch {
    Fail 'create post' $_.Exception.Message
  }
}

Write-Host ('-' * 60)
Write-Host 'Done. Open http://localhost:5173 to test the UI.' -ForegroundColor Cyan
Write-Host ''
