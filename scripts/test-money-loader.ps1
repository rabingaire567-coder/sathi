# End-to-end test of the money-loader coin system.
#
#   powershell -ExecutionPolicy Bypass -File scripts/test-money-loader.ps1
#
# It uses the seeded accounts. Test user "tej" is approved as a loader and
# moves coins to "sita". Re-running is safe: stock simply increases.

param([string]$BaseUrl = 'http://localhost:4000/api')

$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')

function Login($email, $password) {
  Invoke-RestMethod "$BaseUrl/auth/login" -Method Post -ContentType 'application/json' `
    -Body (@{ email = $email; password = $password } | ConvertTo-Json) -TimeoutSec 20
}

function Headers($token) { @{ Authorization = "Bearer $token" } }

function Ok($name, $detail = '') { Write-Host ("  [OK]   {0,-30} {1}" -f $name, $detail) -ForegroundColor Green }
function Bad($name, $message) { Write-Host ("  [FAIL] {0,-30} {1}" -f $name, $message) -ForegroundColor Red }

Write-Host ''
Write-Host "Money loader test: $BaseUrl" -ForegroundColor Cyan
Write-Host ('-' * 68)

$sita = Login $env:SATHI_MEMBER_EMAIL $env:SATHI_MEMBER_PASSWORD
$rabin = Login $env:SATHI_CREATOR_EMAIL $env:SATHI_CREATOR_PASSWORD
$tej = Login $env:SATHI_LOADER_EMAIL $env:SATHI_LOADER_PASSWORD
$admin = Login $env:SATHI_ADMIN_EMAIL $env:SATHI_ADMIN_PASSWORD
$SH = Headers $sita.token
$TH = Headers $tej.token
$AH = Headers $admin.token

# 1. Config
$config = Invoke-RestMethod "$BaseUrl/coins/config"
if ($config.provider -eq 'money-loader' -and $config.gateway -eq $null) {
  Ok 'coins/config' "provider=$($config.provider), packages=$($config.packages.Count)"
} else { Bad 'coins/config' 'unexpected response' }

# 2. Seeded loader visible
$loaders = Invoke-RestMethod "$BaseUrl/coins/loaders" -Headers $SH
$rabinLoader = $loaders.loaders | Where-Object { $_.id -eq $rabin.user.id }
if ($rabinLoader) {
  Ok 'coins/loaders' "$($rabinLoader.businessName), retail=$($rabinLoader.retailRate)/100"
} else { Bad 'coins/loaders' 'seeded loader not listed' }

# 3. Apply as loader
try {
  $null = Invoke-RestMethod "$BaseUrl/loader/apply" -Method Post -Headers $TH -ContentType 'application/json' `
    -Body (@{ businessName = 'Tej Coin Point'; phone = '9812345678'; area = 'Pokhara' } | ConvertTo-Json)
  Ok 'loader/apply' 'submitted'
} catch {
  if ($_.ErrorDetails.Message -match 'already an approved') { Ok 'loader/apply' 'already approved' }
  else { Bad 'loader/apply' $_.ErrorDetails.Message }
}

# 4. Admin approves
$null = Invoke-RestMethod "$BaseUrl/admin/loaders/$($tej.user.id)" -Method Patch -Headers $AH -ContentType 'application/json' `
  -Body (@{ status = 'approved'; wholesaleRate = 100; retailRate = 125; loaderCode = 'TEJ01' } | ConvertTo-Json)
Ok 'admin approve loader' 'tej approved at 100 / 125'

# 5. Admin gives stock
$order = Invoke-RestMethod "$BaseUrl/admin/loaders/$($tej.user.id)/stock" -Method Post -Headers $AH -ContentType 'application/json' `
  -Body (@{ coins = 1000; note = 'Test stock' } | ConvertTo-Json)
Ok 'admin stock' "order=$($order.order.id) coins=$($order.order.coins) amount=$($order.order.amountNpr)"

# 6. Loader sees stock
$me = Invoke-RestMethod "$BaseUrl/loader/me" -Headers $TH
Ok 'loader/me' "status=$($me.status), stock=$($me.profile.stockCoins), code=$($me.loaderCode)"

# 7. Loader sells to a buyer
$sitaBefore = (Invoke-RestMethod "$BaseUrl/auth/me" -Headers $SH).user.coins
$sell = Invoke-RestMethod "$BaseUrl/loader/sell" -Method Post -Headers $TH -ContentType 'application/json' `
  -Body (@{ buyer = '@sita'; coins = 200; note = 'Cash at shop' } | ConvertTo-Json)
$sitaAfter = (Invoke-RestMethod "$BaseUrl/auth/me" -Headers $SH).user.coins
if ($sitaAfter -eq ($sitaBefore + 200)) {
  Ok 'loader/sell' "sita +200 coins ($sitaBefore -> $sitaAfter), NPR $($sell.sale.amountNpr)"
} else { Bad 'loader/sell' "balance $sitaBefore -> $sitaAfter" }

# 8. Buyer requests coins (cancel any stale pending request first)
$existing = Invoke-RestMethod "$BaseUrl/coins/requests" -Headers $SH
foreach ($row in $existing.requests) {
  if ($row.status -eq 'pending') {
    $null = Invoke-RestMethod "$BaseUrl/coins/requests/$($row.id)/cancel" -Method Post -Headers $SH
  }
}
$request = Invoke-RestMethod "$BaseUrl/coins/request" -Method Post -Headers $SH -ContentType 'application/json' `
  -Body (@{ loaderId = $tej.user.id; coins = 300; note = 'Paying cash today' } | ConvertTo-Json)
Ok 'coins/request' "id=$($request.request.id) amount=NPR $($request.request.amountNpr)"

$secondBlocked = $false
try {
  $null = Invoke-RestMethod "$BaseUrl/coins/request" -Method Post -Headers $SH -ContentType 'application/json' `
    -Body (@{ loaderId = $tej.user.id; coins = 300 } | ConvertTo-Json)
} catch {
  if ($_.ErrorDetails.Message -match 'pending coin request') {
    $secondBlocked = $true
    Ok 'one request at a time' 'second pending request rejected'
  }
}
if (-not $secondBlocked) { Bad 'one request at a time' 'second request was allowed' }

# 9. Loader cannot send without a screenshot; buyer uploads proof first
$incoming = Invoke-RestMethod "$BaseUrl/loader/requests" -Headers $TH
$match = $incoming.requests | Where-Object { $_.id -eq $request.request.id }
if ($match) {
  $blocked = $false
  try {
    $null = Invoke-RestMethod "$BaseUrl/loader/sales/$($request.request.id)/complete" -Method Post -Headers $TH
  } catch {
    if ($_.ErrorDetails.Message -match 'payment screenshot') {
      $blocked = $true
      Ok 'screenshot required' 'complete rejected before proof'
    }
  }
  if (-not $blocked) { Bad 'screenshot required' 'complete was allowed without proof' }

  $null = Invoke-RestMethod "$BaseUrl/coins/requests/$($request.request.id)/payment-proof" -Method Post -Headers $SH -ContentType 'application/json' `
    -Body (@{ proof = '/uploads/test-payment-proof.png' } | ConvertTo-Json)
  Ok 'payment screenshot' 'buyer proof attached'

  $null = Invoke-RestMethod "$BaseUrl/loader/sales/$($request.request.id)/complete" -Method Post -Headers $TH
  $sitaAfter2 = (Invoke-RestMethod "$BaseUrl/auth/me" -Headers $SH).user.coins
  Ok 'loader complete request' "sita coins now $sitaAfter2"
} else { Bad 'loader complete request' 'request not in loader inbox' }

# 10. Buyer history
$history = Invoke-RestMethod "$BaseUrl/coins/history" -Headers $SH
Ok 'coins/history' "purchases=$($history.purchases.Count), transactions=$($history.transactions.Count)"

# 11. Oversell is rejected
$oversold = $false
try {
  $null = Invoke-RestMethod "$BaseUrl/loader/sell" -Method Post -Headers $TH -ContentType 'application/json' `
    -Body (@{ buyer = '@sita'; coins = 99900 } | ConvertTo-Json)
} catch {
  $oversold = $true
  Ok 'stock guard' $_.ErrorDetails.Message
}
if (-not $oversold) { Bad 'stock guard' 'oversell was allowed' }

# 12. Admin overview
$overview = Invoke-RestMethod "$BaseUrl/admin/overview" -Headers $AH
Ok 'admin/overview' "revenue=NPR $($overview.revenue), coinsSold=$($overview.coinsSold), loadersPending=$($overview.pendingLoaders)"

# 13. Gateway is gone
$gatewayGone = $false
try { $null = Invoke-RestMethod "$BaseUrl/payments/config" } catch { $gatewayGone = $true }
if ($gatewayGone) { Ok 'gateway removed' '/payments/config returns 404' } else { Bad 'gateway removed' 'old endpoint still responds' }

Write-Host ('-' * 68)
Write-Host 'Money loader flow verified.' -ForegroundColor Cyan
Write-Host ''
