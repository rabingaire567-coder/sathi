# End-to-end test for the marketplace backend:
# coin-priced listings, escrow orders, delivery, refunds, disputes and reports.
#
# Run from the repository root:
#   powershell -ExecutionPolicy Bypass -File scripts/test-marketplace.ps1
#
# Creates a temporary seller and buyer, credits the buyer with test coins, then
# deletes both accounts at the end. Starter accounts are never charged.

param(
  [string]$BaseUrl = 'http://localhost:4000/api'
)

$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')
$script:passed = 0
$script:failed = 0
$script:sellerEmail = $null
$script:buyerEmail = $null

function Pass($name, $detail = '') {
  $script:passed++
  Write-Host ("  [OK] {0,-32} {1}" -f $name, $detail) -ForegroundColor Green
}

function Fail($name, $message) {
  $script:failed++
  Write-Host ("  [FAIL] {0,-30} {1}" -f $name, $message) -ForegroundColor Red
}

function Check($name, $condition, $detail = '') {
  if ($condition) { Pass $name $detail } else { Fail $name $detail }
}

function StatusOf($errorRecord) {
  try { return [int]$errorRecord.Exception.Response.StatusCode } catch { return 0 }
}

function Login($email, $password) {
  return Invoke-RestMethod "$BaseUrl/auth/login" -Method Post -ContentType 'application/json' `
    -Body (@{ email = $email; password = $password } | ConvertTo-Json) -TimeoutSec 20
}

function Register($name, $email, $handle) {
  return Invoke-RestMethod "$BaseUrl/auth/register" -Method Post -ContentType 'application/json' `
    -Body (@{ name = $name; email = $email; handle = $handle; password = 'Market@123' } | ConvertTo-Json) `
    -TimeoutSec 20
}

$helperPath = Join-Path $env:TEMP 'sathi-market-db.js'
$env:PRISMA_CLIENT_PATH = (Join-Path $PSScriptRoot '..\node_modules\@prisma\client')
if (-not $env:DATABASE_URL) { $env:DATABASE_URL = 'file:./dev.db' }
@'
const { PrismaClient } = require(process.env.PRISMA_CLIENT_PATH);
const prisma = new PrismaClient();
const [action, emailA, emailB, coins] = process.argv.slice(2);

(async () => {
  if (action === 'credit') {
    const user = await prisma.user.update({ where: { email: emailA }, data: { coins: Number(coins) } });
    console.log(user.coins);
  } else if (action === 'cleanup') {
    await prisma.user.deleteMany({ where: { email: { in: [emailA, emailB] } } });
    console.log('deleted');
  }
})()
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
'@ | Set-Content -Path $helperPath -Encoding UTF8

Write-Host ''
Write-Host "Sathi marketplace test: $BaseUrl" -ForegroundColor Cyan
Write-Host ('-' * 70)

try {
  $health = Invoke-RestMethod "$BaseUrl/health" -TimeoutSec 20
  Pass 'health' "v$($health.version), $($health.database)"
} catch {
  Fail 'health' $_.Exception.Message
  throw
}

$admin = Login $env:SATHI_ADMIN_EMAIL $env:SATHI_ADMIN_PASSWORD
$sita = Login $env:SATHI_MEMBER_EMAIL $env:SATHI_MEMBER_PASSWORD
$adminHeaders = @{ Authorization = "Bearer $($admin.token)" }
$sitaHeaders = @{ Authorization = "Bearer $($sita.token)" }
Pass 'login' "$($admin.user.name), $($sita.user.name)"

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$suffix = Get-Date -Format 'HHmmss'
$script:sellerEmail = "mkt-seller-$stamp@example.test"
$script:buyerEmail = "mkt-buyer-$stamp@example.test"
$seller = $null
$buyer = $null
$sellerHeaders = $null
$buyerHeaders = $null
$productId = $null
$cancelProductId = $null
$disputeProductId = $null
$expensiveProductId = $null
$orderId = $null
$cancelOrderId = $null
$disputeOrderId = $null

try {
  $seller = Register 'Market Seller' $script:sellerEmail "mktsell$suffix"
  $buyer = Register 'Market Buyer' $script:buyerEmail "mktbuy$suffix"
  $sellerHeaders = @{ Authorization = "Bearer $($seller.token)" }
  $buyerHeaders = @{ Authorization = "Bearer $($buyer.token)" }
  Check 'temporary accounts' ([bool]$seller.user.id -and [bool]$buyer.user.id) `
    "seller=@$($seller.user.handle), buyer=@$($buyer.user.handle)"

  Push-Location (Join-Path $PSScriptRoot '..\server')
  try {
    $credited = node $helperPath credit $script:buyerEmail '-' 1000
  } finally {
    Pop-Location
  }
  Check 'buyer funded' ([int]$credited -eq 1000) "coins=$credited"

  # ── Listings ──────────────────────────────────────────────────────────
  $createBody = @{
    title = "Test camera $stamp"
    description = 'A clean test camera used by the automated marketplace check.'
    priceCoins = 100
    stock = 2
    category = 'Electronics'
    condition = 'Like new'
    location = 'Pokhara'
  } | ConvertTo-Json
  $created = Invoke-RestMethod "$BaseUrl/products" -Method Post -Headers $sellerHeaders `
    -ContentType 'application/json' -Body $createBody -TimeoutSec 20
  $productId = $created.product.id
  Check 'create listing' ($created.product.priceCoins -eq 100 -and $created.product.stock -eq 2 -and $created.product.priceNpr -eq 120) `
    "coins=$($created.product.priceCoins), npr=$($created.product.priceNpr)"

  $list = Invoke-RestMethod "$BaseUrl/products?q=$stamp" -Headers $buyerHeaders -TimeoutSec 20
  $found = @($list.products | Where-Object { $_.id -eq $productId })
  Check 'search listings' ($found.Count -eq 1 -and $found[0].mine -eq $false) "total=$($list.total)"

  $filtered = Invoke-RestMethod "$BaseUrl/products?q=$stamp&minCoins=90&maxCoins=110&condition=Like%20new&sort=price_asc" `
    -Headers $buyerHeaders -TimeoutSec 20
  Check 'coin and condition filters' ($filtered.total -eq 1) "total=$($filtered.total)"

  $sellerList = Invoke-RestMethod "$BaseUrl/products?mine=true&q=$stamp" -Headers $sellerHeaders -TimeoutSec 20
  $sellerProduct = @($sellerList.products | Where-Object { $_.id -eq $productId })
  Check 'my listings' ($sellerProduct.Count -eq 1 -and $sellerProduct[0].mine -eq $true) "total=$($sellerList.total)"

  $detail = Invoke-RestMethod "$BaseUrl/products/$productId" -Headers $buyerHeaders -TimeoutSec 20
  Check 'product detail' ($detail.product.viewsCount -ge 1 -and $detail.product.seller.handle -eq $seller.user.handle) `
    "views=$($detail.product.viewsCount)"

  $editStatus = 0
  try {
    Invoke-RestMethod "$BaseUrl/products/$productId" -Method Patch -Headers $buyerHeaders `
      -ContentType 'application/json' -Body (@{ title = 'Hijacked listing' } | ConvertTo-Json) -TimeoutSec 20 | Out-Null
  } catch { $editStatus = StatusOf $_ }
  Check 'only seller edits' ($editStatus -eq 403) "status=$editStatus"

  $deleteStatus = 0
  try {
    Invoke-RestMethod "$BaseUrl/products/$productId" -Method Delete -Headers $buyerHeaders -TimeoutSec 20 | Out-Null
  } catch { $deleteStatus = StatusOf $_ }
  Check 'only seller deletes' ($deleteStatus -eq 403) "status=$deleteStatus"

  $edited = Invoke-RestMethod "$BaseUrl/products/$productId" -Method Patch -Headers $sellerHeaders `
    -ContentType 'application/json' -Body (@{ priceCoins = 120; stock = 2 } | ConvertTo-Json) -TimeoutSec 20
  Check 'edit price and stock' ($edited.product.priceCoins -eq 120 -and $edited.product.priceNpr -eq 144) `
    "coins=$($edited.product.priceCoins), npr=$($edited.product.priceNpr)"

  # Put the price back so the order maths stay easy to read.
  Invoke-RestMethod "$BaseUrl/products/$productId" -Method Patch -Headers $sellerHeaders `
    -ContentType 'application/json' -Body (@{ priceCoins = 100 } | ConvertTo-Json) -TimeoutSec 20 | Out-Null

  # ── Orders and escrow ─────────────────────────────────────────────────
  $ownStatus = 0
  try {
    Invoke-RestMethod "$BaseUrl/orders" -Method Post -Headers $sellerHeaders `
      -ContentType 'application/json' -Body (@{ productId = $productId } | ConvertTo-Json) -TimeoutSec 20 | Out-Null
  } catch { $ownStatus = StatusOf $_ }
  Check 'self order blocked' ($ownStatus -eq 400) "status=$ownStatus"

  $overStock = 0
  try {
    Invoke-RestMethod "$BaseUrl/orders" -Method Post -Headers $buyerHeaders `
      -ContentType 'application/json' -Body (@{ productId = $productId; quantity = 3 } | ConvertTo-Json) -TimeoutSec 20 | Out-Null
  } catch { $overStock = StatusOf $_ }
  Check 'stock limit enforced' ($overStock -eq 409) "status=$overStock"

  $idemKey = "test-$stamp-order-1"
  $orderBody = @{
    productId = $productId
    quantity = 2
    address = 'Lakeside, Pokhara'
    note = 'Please call before delivery.'
    idempotencyKey = $idemKey
  } | ConvertTo-Json
  $placed = Invoke-RestMethod "$BaseUrl/orders" -Method Post -Headers $buyerHeaders `
    -ContentType 'application/json' -Body $orderBody -TimeoutSec 20
  $orderId = $placed.order.id
  Check 'order held in escrow' ($placed.order.status -eq 'pending' -and $placed.order.amountCoins -eq 200 -and $placed.balance -eq 800) `
    "status=$($placed.order.status), balance=$($placed.balance)"

  $duplicate = Invoke-RestMethod "$BaseUrl/orders" -Method Post -Headers $buyerHeaders `
    -ContentType 'application/json' -Body $orderBody -TimeoutSec 20
  Check 'idempotent retry' ($duplicate.order.id -eq $orderId -and $duplicate.duplicate -eq $true -and $duplicate.balance -eq 800) `
    "duplicate=$($duplicate.duplicate)"

  $detail = Invoke-RestMethod "$BaseUrl/products/$productId" -Headers $buyerHeaders -TimeoutSec 20
  Check 'stock sold out' ($detail.product.stock -eq 0 -and $detail.product.status -eq 'sold') `
    "stock=$($detail.product.stock), status=$($detail.product.status)"

  $soldOutStatus = 0
  try {
    Invoke-RestMethod "$BaseUrl/orders" -Method Post -Headers $buyerHeaders `
      -ContentType 'application/json' -Body (@{ productId = $productId } | ConvertTo-Json) -TimeoutSec 20 | Out-Null
  } catch { $soldOutStatus = StatusOf $_ }
  Check 'sold listing rejects order' ($soldOutStatus -eq 409) "status=$soldOutStatus"

  $purchases = Invoke-RestMethod "$BaseUrl/orders" -Headers $buyerHeaders -TimeoutSec 20
  $purchase = @($purchases.purchases | Where-Object { $_.id -eq $orderId })
  Check 'buyer purchase list' ($purchase.Count -eq 1 -and $purchase[0].role -eq 'buyer' -and $purchase[0].canCancel -eq $true) `
    "count=$($purchase.Count)"

  $sales = Invoke-RestMethod "$BaseUrl/orders" -Headers $sellerHeaders -TimeoutSec 20
  $sale = @($sales.sales | Where-Object { $_.id -eq $orderId })
  Check 'seller sale list' ($sale.Count -eq 1 -and $sale[0].role -eq 'seller' -and $sale[0].canConfirm -eq $true) `
    "count=$($sale.Count)"

  $viewStatus = 0
  try {
    Invoke-RestMethod "$BaseUrl/orders/$orderId" -Headers $sitaHeaders -TimeoutSec 20 | Out-Null
  } catch { $viewStatus = StatusOf $_ }
  Check 'order private' ($viewStatus -eq 403) "status=$viewStatus"

  $buyerConfirm = 0
  try {
    Invoke-RestMethod "$BaseUrl/orders/$orderId/confirm" -Method Post -Headers $buyerHeaders -TimeoutSec 20 | Out-Null
  } catch { $buyerConfirm = StatusOf $_ }
  Check 'seller confirms only' ($buyerConfirm -eq 403) "status=$buyerConfirm"

  $confirmed = Invoke-RestMethod "$BaseUrl/orders/$orderId/confirm" -Method Post -Headers $sellerHeaders -TimeoutSec 20
  Check 'confirm order' ($confirmed.order.status -eq 'confirmed' -and [bool]$confirmed.order.confirmedAt) `
    "status=$($confirmed.order.status)"

  $buyerShip = 0
  try {
    Invoke-RestMethod "$BaseUrl/orders/$orderId/ship" -Method Post -Headers $buyerHeaders -TimeoutSec 20 | Out-Null
  } catch { $buyerShip = StatusOf $_ }
  Check 'seller ships only' ($buyerShip -eq 403) "status=$buyerShip"

  $shipped = Invoke-RestMethod "$BaseUrl/orders/$orderId/ship" -Method Post -Headers $sellerHeaders -TimeoutSec 20
  Check 'ship order' ($shipped.order.status -eq 'shipped' -and [bool]$shipped.order.shippedAt) `
    "status=$($shipped.order.status)"

  $sellerShipAgain = 0
  try {
    Invoke-RestMethod "$BaseUrl/orders/$orderId/ship" -Method Post -Headers $sellerHeaders -TimeoutSec 20 | Out-Null
  } catch { $sellerShipAgain = StatusOf $_ }
  Check 'status machine guarded' ($sellerShipAgain -eq 409) "status=$sellerShipAgain"

  $delivered = Invoke-RestMethod "$BaseUrl/orders/$orderId/receive" -Method Post -Headers $buyerHeaders -TimeoutSec 20
  Check 'receive releases escrow' ($delivered.order.status -eq 'delivered' -and $delivered.releasedCoins -eq 200) `
    "released=$($delivered.releasedCoins)"

  $sellerMe = Invoke-RestMethod "$BaseUrl/auth/me" -Headers $sellerHeaders -TimeoutSec 20
  Check 'seller paid in coins' ($sellerMe.user.coins -eq 200) "coins=$($sellerMe.user.coins)"

  $buyerMe = Invoke-RestMethod "$BaseUrl/auth/me" -Headers $buyerHeaders -TimeoutSec 20
  Check 'buyer balance after delivery' ($buyerMe.user.coins -eq 800) "coins=$($buyerMe.user.coins)"

  $archiveDelete = 0
  try {
    Invoke-RestMethod "$BaseUrl/products/$productId" -Method Delete -Headers $sellerHeaders -TimeoutSec 20 | Out-Null
  } catch { $archiveDelete = StatusOf $_ }
  Check 'history blocks delete' ($archiveDelete -eq 409) "status=$archiveDelete"

  # ── Cancellation ──────────────────────────────────────────────────────
  $cancelProduct = Invoke-RestMethod "$BaseUrl/products" -Method Post -Headers $sellerHeaders `
    -ContentType 'application/json' -Body (@{
      title = "Cancel test $stamp"
      description = 'A second listing used to test cancellation and refunds.'
      priceCoins = 50
      stock = 1
      category = 'Books'
    } | ConvertTo-Json) -TimeoutSec 20
  $cancelProductId = $cancelProduct.product.id

  $cancelOrder = Invoke-RestMethod "$BaseUrl/orders" -Method Post -Headers $buyerHeaders `
    -ContentType 'application/json' -Body (@{ productId = $cancelProductId } | ConvertTo-Json) -TimeoutSec 20
  $cancelOrderId = $cancelOrder.order.id
  Check 'second order placed' ($cancelOrder.order.status -eq 'pending' -and $cancelOrder.balance -eq 750) `
    "balance=$($cancelOrder.balance)"

  $cancelled = Invoke-RestMethod "$BaseUrl/orders/$cancelOrderId/cancel" -Method Post -Headers $buyerHeaders -TimeoutSec 20
  Check 'buyer cancels and is refunded' ($cancelled.order.status -eq 'cancelled' -and $cancelled.refundedCoins -eq 50) `
    "refunded=$($cancelled.refundedCoins)"

  $cancelDetail = Invoke-RestMethod "$BaseUrl/products/$cancelProductId" -Headers $buyerHeaders -TimeoutSec 20
  Check 'stock restored on cancel' ($cancelDetail.product.stock -eq 1 -and $cancelDetail.product.status -eq 'active') `
    "stock=$($cancelDetail.product.stock), status=$($cancelDetail.product.status)"

  $cancelAgain = 0
  try {
    Invoke-RestMethod "$BaseUrl/orders/$cancelOrderId/cancel" -Method Post -Headers $buyerHeaders -TimeoutSec 20 | Out-Null
  } catch { $cancelAgain = StatusOf $_ }
  Check 'double cancel blocked' ($cancelAgain -eq 409) "status=$cancelAgain"

  # ── Dispute and admin resolution ──────────────────────────────────────
  $disputeProduct = Invoke-RestMethod "$BaseUrl/products" -Method Post -Headers $sellerHeaders `
    -ContentType 'application/json' -Body (@{
      title = "Dispute test $stamp"
      description = 'A third listing used to test disputes and admin refunds.'
      priceCoins = 30
      stock = 1
      category = 'Other'
    } | ConvertTo-Json) -TimeoutSec 20
  $disputeProductId = $disputeProduct.product.id

  $disputeOrder = Invoke-RestMethod "$BaseUrl/orders" -Method Post -Headers $buyerHeaders `
    -ContentType 'application/json' -Body (@{ productId = $disputeProductId } | ConvertTo-Json) -TimeoutSec 20
  $disputeOrderId = $disputeOrder.order.id
  Invoke-RestMethod "$BaseUrl/orders/$disputeOrderId/confirm" -Method Post -Headers $sellerHeaders -TimeoutSec 20 | Out-Null
  Invoke-RestMethod "$BaseUrl/orders/$disputeOrderId/ship" -Method Post -Headers $sellerHeaders -TimeoutSec 20 | Out-Null

  $disputed = Invoke-RestMethod "$BaseUrl/orders/$disputeOrderId/dispute" -Method Post -Headers $buyerHeaders -TimeoutSec 20
  Check 'open dispute' ($disputed.order.status -eq 'disputed') "status=$($disputed.order.status)"

  $disputes = Invoke-RestMethod "$BaseUrl/admin/disputes" -Headers $adminHeaders -TimeoutSec 20
  Check 'admin dispute queue' ([bool](@($disputes.disputes | Where-Object { $_.id -eq $disputeOrderId }))) `
    "count=$($disputes.disputes.Count)"

  $nonAdminResolve = 0
  try {
    Invoke-RestMethod "$BaseUrl/orders/$disputeOrderId/resolve" -Method Post -Headers $buyerHeaders `
      -ContentType 'application/json' -Body (@{ action = 'refund' } | ConvertTo-Json) -TimeoutSec 20 | Out-Null
  } catch { $nonAdminResolve = StatusOf $_ }
  Check 'admin resolves only' ($nonAdminResolve -eq 403) "status=$nonAdminResolve"

  $resolved = Invoke-RestMethod "$BaseUrl/orders/$disputeOrderId/resolve" -Method Post -Headers $adminHeaders `
    -ContentType 'application/json' -Body (@{ action = 'refund' } | ConvertTo-Json) -TimeoutSec 20
  Check 'admin refunds dispute' ($resolved.order.status -eq 'refunded') "status=$($resolved.order.status)"

  $buyerMe = Invoke-RestMethod "$BaseUrl/auth/me" -Headers $buyerHeaders -TimeoutSec 20
  Check 'refund reaches buyer' ($buyerMe.user.coins -eq 800) "coins=$($buyerMe.user.coins)"

  $disputeDetail = Invoke-RestMethod "$BaseUrl/products/$disputeProductId" -Headers $buyerHeaders -TimeoutSec 20
  Check 'refund restores stock' ($disputeDetail.product.stock -eq 1 -and $disputeDetail.product.status -eq 'active') `
    "stock=$($disputeDetail.product.stock)"

  # ── Reports and moderation ────────────────────────────────────────────
  $reportBody = @{ reason = 'scam'; details = 'The photos look copied from another listing.' } | ConvertTo-Json
  $report = Invoke-RestMethod "$BaseUrl/products/$disputeProductId/report" -Method Post -Headers $buyerHeaders `
    -ContentType 'application/json' -Body $reportBody -TimeoutSec 20
  Check 'report listing' ($report.ok -eq $true -and $report.duplicate -ne $true) "ok=$($report.ok)"

  $duplicateReport = Invoke-RestMethod "$BaseUrl/products/$disputeProductId/report" -Method Post -Headers $buyerHeaders `
    -ContentType 'application/json' -Body $reportBody -TimeoutSec 20
  Check 'duplicate report merged' ($duplicateReport.duplicate -eq $true) "duplicate=$($duplicateReport.duplicate)"

  $selfReport = 0
  try {
    Invoke-RestMethod "$BaseUrl/products/$disputeProductId/report" -Method Post -Headers $sellerHeaders `
      -ContentType 'application/json' -Body $reportBody -TimeoutSec 20 | Out-Null
  } catch { $selfReport = StatusOf $_ }
  Check 'self report blocked' ($selfReport -eq 400) "status=$selfReport"

  $reports = Invoke-RestMethod "$BaseUrl/admin/product-reports?status=open" -Headers $adminHeaders -TimeoutSec 20
  $openReport = @($reports.reports | Where-Object { $_.product.id -eq $disputeProductId })
  Check 'admin report queue' ($openReport.Count -eq 1 -and $openReport[0].reporter.handle -eq $buyer.user.handle) `
    "count=$($openReport.Count)"

  $nonAdminReport = 0
  try {
    Invoke-RestMethod "$BaseUrl/admin/product-reports/$($openReport[0].id)" -Method Patch -Headers $buyerHeaders `
      -ContentType 'application/json' -Body (@{ action = 'remove' } | ConvertTo-Json) -TimeoutSec 20 | Out-Null
  } catch { $nonAdminReport = StatusOf $_ }
  Check 'reports are admin-only' ($nonAdminReport -eq 403) "status=$nonAdminReport"

  $actioned = Invoke-RestMethod "$BaseUrl/admin/product-reports/$($openReport[0].id)" -Method Patch -Headers $adminHeaders `
    -ContentType 'application/json' -Body (@{ action = 'remove' } | ConvertTo-Json) -TimeoutSec 20
  Check 'admin removes listing' ($actioned.ok -eq $true) "action=$($actioned.action)"

  $removedStatus = 0
  try {
    Invoke-RestMethod "$BaseUrl/products/$disputeProductId" -Headers $buyerHeaders -TimeoutSec 20 | Out-Null
  } catch { $removedStatus = StatusOf $_ }
  Check 'removed listing hidden' ($removedStatus -eq 404) "status=$removedStatus"

  # ── Insufficient balance and archive ──────────────────────────────────
  $expensive = Invoke-RestMethod "$BaseUrl/products" -Method Post -Headers $sellerHeaders `
    -ContentType 'application/json' -Body (@{
      title = "Expensive test $stamp"
      description = 'A listing priced higher than the buyer wallet to test the balance guard.'
      priceCoins = 5000
      stock = 1
      category = 'Accessories'
    } | ConvertTo-Json) -TimeoutSec 20
  $expensiveProductId = $expensive.product.id

  $poorStatus = 0
  $poorMessage = ''
  try {
    Invoke-RestMethod "$BaseUrl/orders" -Method Post -Headers $buyerHeaders `
      -ContentType 'application/json' -Body (@{ productId = $expensiveProductId } | ConvertTo-Json) -TimeoutSec 20 | Out-Null
  } catch {
    $poorStatus = StatusOf $_
    $poorMessage = $_.ErrorDetails.Message
  }
  Check 'insufficient coins blocked' ($poorStatus -eq 402) "status=$poorStatus"

  $buyerMe = Invoke-RestMethod "$BaseUrl/auth/me" -Headers $buyerHeaders -TimeoutSec 20
  Check 'failed order never charges' ($buyerMe.user.coins -eq 800) "coins=$($buyerMe.user.coins)"

  $archived = Invoke-RestMethod "$BaseUrl/products/$cancelProductId" -Method Patch -Headers $sellerHeaders `
    -ContentType 'application/json' -Body (@{ status = 'archived' } | ConvertTo-Json) -TimeoutSec 20
  Check 'archive listing' ($archived.product.status -eq 'archived') "status=$($archived.product.status)"

  $archivedList = Invoke-RestMethod "$BaseUrl/products?q=$stamp" -Headers $buyerHeaders -TimeoutSec 20
  Check 'archived hidden from browse' (-not (@($archivedList.products | Where-Object { $_.id -eq $cancelProductId }))) `
    "total=$($archivedList.total)"

  # ── Notifications ─────────────────────────────────────────────────────
  $sellerNotes = Invoke-RestMethod "$BaseUrl/notifications" -Headers $sellerHeaders -TimeoutSec 20
  $orderNotes = @($sellerNotes.notifications | Where-Object { $_.type -eq 'order' })
  Check 'order notifications' ($orderNotes.Count -ge 3) "count=$($orderNotes.Count)"
} catch {
  Fail 'unexpected error' $_.Exception.Message
  Write-Host $_.ScriptStackTrace -ForegroundColor DarkGray
} finally {
  # ── Cleanup ───────────────────────────────────────────────────────────
  try {
    Push-Location (Join-Path $PSScriptRoot '..\server')
    try {
      node $helperPath cleanup $script:sellerEmail $script:buyerEmail | Out-Null
    } finally {
      Pop-Location
    }
  } catch { }

  try { Remove-Item $helperPath -Force -ErrorAction SilentlyContinue } catch { }
}

Write-Host ('-' * 70)
if ($script:failed -eq 0) {
  Write-Host "All $($script:passed) checks passed." -ForegroundColor Green
  exit 0
}
Write-Host "$($script:passed) passed, $($script:failed) failed." -ForegroundColor Red
exit 1
