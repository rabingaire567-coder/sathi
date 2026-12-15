# End-to-end test for the wallet, gifts and coins module:
# gift idempotency, P2P coin transfers, atomic withdrawals, admin ledger,
# balance adjustments, gift catalogue and the admin audit trail.
#
# Run from the repository root:
#   powershell -ExecutionPolicy Bypass -File scripts/test-wallet.ps1
#
# Creates two temporary members, credits one with test coins, then deletes
# both accounts at the end. Starter accounts are never charged.

param(
  [string]$BaseUrl = 'http://localhost:4000/api'
)

$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')
$script:passed = 0
$script:failed = 0
$script:memberAEmail = $null
$script:memberBEmail = $null

function Pass($name, $detail = '') {
  $script:passed++
  Write-Host ("  [OK] {0,-34} {1}" -f $name, $detail) -ForegroundColor Green
}

function Fail($name, $message) {
  $script:failed++
  Write-Host ("  [FAIL] {0,-32} {1}" -f $name, $message) -ForegroundColor Red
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
    -Body (@{ name = $name; email = $email; handle = $handle; password = 'Wallet@123' } | ConvertTo-Json) `
    -TimeoutSec 20
}

function Post($path, $headers, $body) {
  return Invoke-RestMethod "$BaseUrl$path" -Method Post -Headers $headers `
    -ContentType 'application/json' -Body ($body | ConvertTo-Json -Depth 5) -TimeoutSec 20
}

function Patch($path, $headers, $body) {
  return Invoke-RestMethod "$BaseUrl$path" -Method Patch -Headers $headers `
    -ContentType 'application/json' -Body ($body | ConvertTo-Json -Depth 5) -TimeoutSec 20
}

$helperPath = Join-Path $env:TEMP 'sathi-wallet-db.js'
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
  } else if (action === 'deleteGift') {
    await prisma.gift.deleteMany({ where: { id: emailA } });
    console.log('deleted');
  } else if (action === 'cleanup') {
    const users = await prisma.user.findMany({
      where: { email: { in: [emailA, emailB] } },
      select: { id: true },
    });
    const ids = users.map((user) => user.id);
    if (ids.length) {
      await prisma.adminAudit.deleteMany({ where: { targetUserId: { in: ids } } });
    }
    await prisma.adminAudit.deleteMany({ where: { note: { startsWith: 'Test Khukuri' } } });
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
Write-Host "Sathi wallet test: $BaseUrl" -ForegroundColor Cyan
Write-Host ('-' * 74)

try {
  $health = Invoke-RestMethod "$BaseUrl/health" -TimeoutSec 20
  Pass 'health' "v$($health.version), $($health.database)"
} catch {
  Fail 'health' $_.Exception.Message
  throw
}

$admin = Login $env:SATHI_ADMIN_EMAIL $env:SATHI_ADMIN_PASSWORD
$adminHeaders = @{ Authorization = "Bearer $($admin.token)" }
Pass 'admin login' $admin.user.handle

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$suffix = Get-Date -Format 'HHmmss'
$script:memberAEmail = "wal-a-$stamp@example.test"
$script:memberBEmail = "wal-b-$stamp@example.test"

$memberA = $null
$memberB = $null
$aHeaders = $null
$bHeaders = $null
$giftId = $null
$createdGiftId = $null

try {
  $memberA = Register 'Wallet Sender' $script:memberAEmail "walsnd$suffix"
  $memberB = Register 'Wallet Receiver' $script:memberBEmail "walrcv$suffix"
  $aHeaders = @{ Authorization = "Bearer $($memberA.token)" }
  $bHeaders = @{ Authorization = "Bearer $($memberB.token)" }
  Check 'temporary accounts' ([bool]$memberA.user.id -and [bool]$memberB.user.id) `
    "A=@$($memberA.user.handle), B=@$($memberB.user.handle)"

  Push-Location (Join-Path $PSScriptRoot '..\server')
  try {
    $credited = node $helperPath credit $script:memberAEmail '-' 500
  } finally {
    Pop-Location
  }
  Check 'sender funded' ([int]$credited -eq 500) "coins=$credited"

  # ── Gift catalogue and idempotent sends ───────────────────────────────
  $catalogue = Invoke-RestMethod "$BaseUrl/gifts" -Headers $aHeaders -TimeoutSec 20
  $giftId = @($catalogue.gifts | Where-Object { $_.key -ne 'custom' })[0].id
  Check 'gift catalogue' ($catalogue.coins -eq 500 -and $catalogue.gifts.Count -ge 1 -and [bool]$giftId) `
    "gifts=$($catalogue.gifts.Count), share=$($catalogue.creatorSharePercent)%"

  $giftKey = "wal-$stamp-gift-1"
  $sentGift = Post '/gifts/send' $aHeaders @{
    giftKey = 'momo'
    receiverId = $memberB.user.id
    message = 'Thanks for the help!'
    idempotencyKey = $giftKey
  }
  $giftCoins = [int]$sentGift.giftTransaction.coins
  $expectedShare = [math]::Round($giftCoins * 0.7 * 100) / 100
  Check 'send gift' ($sentGift.coins -eq (500 - $giftCoins) -and $sentGift.giftTransaction.message -eq 'Thanks for the help!') `
    "coins=$($sentGift.coins), price=$giftCoins, share=$($sentGift.creatorShare)"

  $retryGift = Post '/gifts/send' $aHeaders @{
    giftKey = 'momo'
    receiverId = $memberB.user.id
    idempotencyKey = $giftKey
  }
  Check 'gift retry is idempotent' ($retryGift.duplicate -eq $true -and $retryGift.coins -eq $sentGift.coins) `
    "coins=$($retryGift.coins)"

  $bAfterGift = Invoke-RestMethod "$BaseUrl/auth/me" -Headers $bHeaders -TimeoutSec 20
  Check 'creator paid 70%' ([math]::Round($bAfterGift.user.balance * 100) / 100 -eq $expectedShare) `
    "balance=$($bAfterGift.user.balance)"

  $selfGiftStatus = 0
  try {
    Post '/gifts/send' $aHeaders @{ giftKey = 'momo'; receiverId = $memberA.user.id; idempotencyKey = "wal-$stamp-self" } | Out-Null
  } catch { $selfGiftStatus = StatusOf $_ }
  Check 'self gift blocked' ($selfGiftStatus -eq 400) "status=$selfGiftStatus"

  # ── P2P coin transfers ────────────────────────────────────────────────
  $coinsBeforeTransfer = (Invoke-RestMethod "$BaseUrl/auth/me" -Headers $aHeaders -TimeoutSec 20).user.coins
  $transferKey = "wal-$stamp-transfer-1"
  $transfer = Post '/coins/transfer' $aHeaders @{
    recipient = "@$($memberB.user.handle)"
    coins = 120
    note = 'Lunch money'
    idempotencyKey = $transferKey
  }
  Check 'transfer sent' ($transfer.coins -eq ($coinsBeforeTransfer - 120) -and $transfer.transfer.receiver.handle -eq $memberB.user.handle) `
    "left=$($transfer.coins), receiver=@$($transfer.transfer.receiver.handle)"

  $bAfterTransfer = Invoke-RestMethod "$BaseUrl/auth/me" -Headers $bHeaders -TimeoutSec 20
  Check 'receiver credited' ($bAfterTransfer.user.coins -eq 120) "coins=$($bAfterTransfer.user.coins)"

  $transferRetry = Post '/coins/transfer' $aHeaders @{
    recipient = "@$($memberB.user.handle)"
    coins = 120
    note = 'Lunch money'
    idempotencyKey = $transferKey
  }
  Check 'transfer retry is idempotent' ($transferRetry.duplicate -eq $true -and $transferRetry.coins -eq $transfer.coins) `
    "coins=$($transferRetry.coins)"

  $bAfterRetry = Invoke-RestMethod "$BaseUrl/auth/me" -Headers $bHeaders -TimeoutSec 20
  Check 'retry never double credits' ($bAfterRetry.user.coins -eq 120) "coins=$($bAfterRetry.user.coins)"

  $ledger = Invoke-RestMethod "$BaseUrl/coins/transfers" -Headers $aHeaders -TimeoutSec 20
  Check 'transfer ledger' ($ledger.sent.Count -eq 1 -and $ledger.received.Count -eq 0) `
    "sent=$($ledger.sent.Count), received=$($ledger.received.Count)"

  $selfTransferStatus = 0
  try {
    Post '/coins/transfer' $aHeaders @{ recipient = "@$($memberA.user.handle)"; coins = 5; idempotencyKey = "wal-$stamp-self-t" } | Out-Null
  } catch { $selfTransferStatus = StatusOf $_ }
  Check 'self transfer blocked' ($selfTransferStatus -eq 400) "status=$selfTransferStatus"

  $poorTransferStatus = 0
  try {
    Post '/coins/transfer' $aHeaders @{ recipient = "@$($memberB.user.handle)"; coins = 100000; idempotencyKey = "wal-$stamp-poor" } | Out-Null
  } catch { $poorTransferStatus = StatusOf $_ }
  Check 'insufficient coins blocked' ($poorTransferStatus -eq 402) "status=$poorTransferStatus"

  Post "/users/$($memberA.user.id)/block" $bHeaders @{} | Out-Null
  $blockedStatus = 0
  try {
    Post '/coins/transfer' $aHeaders @{ recipient = "@$($memberB.user.handle)"; coins = 5; idempotencyKey = "wal-$stamp-blocked" } | Out-Null
  } catch { $blockedStatus = StatusOf $_ }
  Check 'blocked recipient rejected' ($blockedStatus -eq 403) "status=$blockedStatus"
  Post "/users/$($memberA.user.id)/unblock" $bHeaders @{} | Out-Null

  $coinLedger = Invoke-RestMethod "$BaseUrl/coins/transactions" -Headers $aHeaders -TimeoutSec 20
  $sentTypes = @($coinLedger.transactions | ForEach-Object { $_.type })
  Check 'coin ledger entries' ($sentTypes -contains 'gift_sent' -and $sentTypes -contains 'transfer_sent') `
    "types=$($sentTypes -join ',')"

  $bNotes = Invoke-RestMethod "$BaseUrl/notifications" -Headers $bHeaders -TimeoutSec 20
  $moneyNotes = @($bNotes.notifications | Where-Object { $_.type -eq 'gift' -or $_.type -eq 'coins' })
  Check 'receiver notified' ($moneyNotes.Count -ge 2) "count=$($moneyNotes.Count)"

  # ── Admin balance adjustment and withdrawals ──────────────────────────
  $adjustBalance = Post "/admin/members/$($memberA.user.id)/balance" $adminHeaders @{
    amount = 5000
    note = 'Wallet test funding'
  }
  Check 'admin adds NPR balance' ($adjustBalance.balance -eq 5000) "balance=$($adjustBalance.balance)"

  $wallet = Invoke-RestMethod "$BaseUrl/wallet" -Headers $aHeaders -TimeoutSec 20
  Check 'wallet summary' ($wallet.balance -eq 5000 -and $wallet.pendingWithdrawals -eq 0 -and $wallet.lifetimeEarned -ge 0) `
    "balance=$($wallet.balance), pending=$($wallet.pendingWithdrawals)"

  $withdrawKey = "wal-$stamp-withdraw-1"
  $withdraw = Post '/wallet/withdraw' $aHeaders @{
    amount = 2000
    method = 'bank'
    account = 'Nabil Bank · 0123456789012'
    idempotencyKey = $withdrawKey
  }
  Check 'withdrawal reserved' ($withdraw.withdrawal.status -eq 'pending' -and $withdraw.withdrawal.reference -like 'WD-*') `
    "ref=$($withdraw.withdrawal.reference)"

  $withdrawRetry = Post '/wallet/withdraw' $aHeaders @{
    amount = 2000
    method = 'bank'
    account = 'Nabil Bank · 0123456789012'
    idempotencyKey = $withdrawKey
  }
  Check 'withdrawal retry is idempotent' ($withdrawRetry.duplicate -eq $true -and $withdrawRetry.withdrawal.id -eq $withdraw.withdrawal.id) `
    "id=$($withdrawRetry.withdrawal.id)"

  $walletAfter = Invoke-RestMethod "$BaseUrl/wallet" -Headers $aHeaders -TimeoutSec 20
  Check 'balance reserved once' ($walletAfter.balance -eq 3000 -and $walletAfter.pendingWithdrawals -eq 2000 -and $walletAfter.pendingWithdrawalCount -eq 1) `
    "balance=$($walletAfter.balance), pending=$($walletAfter.pendingWithdrawals)"

  $belowMinStatus = 0
  try {
    Post '/wallet/withdraw' $aHeaders @{ amount = 100; method = 'bank'; account = 'Nabil Bank · 0123456789012'; idempotencyKey = "wal-$stamp-min" } | Out-Null
  } catch { $belowMinStatus = StatusOf $_ }
  Check 'minimum withdrawal enforced' ($belowMinStatus -eq 400) "status=$belowMinStatus"

  $overStatus = 0
  try {
    Post '/wallet/withdraw' $aHeaders @{ amount = 99999; method = 'wallet'; account = '9800000000'; idempotencyKey = "wal-$stamp-over" } | Out-Null
  } catch { $overStatus = StatusOf $_ }
  Check 'over-balance blocked' ($overStatus -eq 400) "status=$overStatus"

  $secondWithdraw = Post '/wallet/withdraw' $aHeaders @{
    amount = 1500
    method = 'wallet'
    account = '9800000000'
    idempotencyKey = "wal-$stamp-withdraw-2"
  }
  Check 'second withdrawal' ($secondWithdraw.withdrawal.status -eq 'pending') "ref=$($secondWithdraw.withdrawal.reference)"

  # Approve the first, reject the second with a reason.
  Invoke-RestMethod "$BaseUrl/admin/withdrawals/$($withdraw.withdrawal.id)" -Method Patch -Headers $adminHeaders `
    -ContentType 'application/json' -Body (@{ status = 'approved' } | ConvertTo-Json) -TimeoutSec 20 | Out-Null
  Invoke-RestMethod "$BaseUrl/admin/withdrawals/$($secondWithdraw.withdrawal.id)" -Method Patch -Headers $adminHeaders `
    -ContentType 'application/json' -Body (@{ status = 'rejected'; note = 'Wallet number did not match the account name.' } | ConvertTo-Json) -TimeoutSec 20 | Out-Null

  $walletAfterReview = Invoke-RestMethod "$BaseUrl/wallet" -Headers $aHeaders -TimeoutSec 20
  Check 'rejected withdrawal refunded' ($walletAfterReview.balance -eq 3000 -and $walletAfterReview.pendingWithdrawals -eq 0) `
    "balance=$($walletAfterReview.balance), pending=$($walletAfterReview.pendingWithdrawals)"

  $withdrawals = Invoke-RestMethod "$BaseUrl/wallet/withdrawals" -Headers $aHeaders -TimeoutSec 20
  $approved = @($withdrawals.withdrawals | Where-Object { $_.id -eq $withdraw.withdrawal.id })[0]
  $rejected = @($withdrawals.withdrawals | Where-Object { $_.id -eq $secondWithdraw.withdrawal.id })[0]
  Check 'withdrawal audit fields' (
    $approved.status -eq 'completed' -and
    $approved.reviewedBy -and
    $rejected.status -eq 'rejected' -and
    $rejected.note -eq 'Wallet number did not match the account name.'
  ) "approved=$($approved.status), rejected=$($rejected.status)"

  $doubleReviewStatus = 0
  try {
    Patch "/admin/withdrawals/$($withdraw.withdrawal.id)" $adminHeaders @{ status = 'approved' } | Out-Null
  } catch { $doubleReviewStatus = StatusOf $_ }
  Check 'processed withdrawal locked' ($doubleReviewStatus -eq 409) "status=$doubleReviewStatus"

  # ── Admin coin adjustment, gift catalogue and audit ───────────────────
  $coinsBeforeAdjust = (Invoke-RestMethod "$BaseUrl/auth/me" -Headers $aHeaders -TimeoutSec 20).user.coins
  $addCoins = Post "/admin/members/$($memberA.user.id)/coins" $adminHeaders @{ amount = 50; note = 'Compensation for a failed order' }
  Check 'admin adds coins' ($addCoins.coins -eq ($coinsBeforeAdjust + 50)) "coins=$($addCoins.coins)"

  $removeCoins = Post "/admin/members/$($memberA.user.id)/coins" $adminHeaders @{ amount = -20; note = 'Correction' }
  Check 'admin removes coins' ($removeCoins.coins -eq ($coinsBeforeAdjust + 30)) "coins=$($removeCoins.coins)"

  $belowZeroStatus = 0
  try {
    Post "/admin/members/$($memberA.user.id)/coins" $adminHeaders @{ amount = -999999; note = 'Should fail' } | Out-Null
  } catch { $belowZeroStatus = StatusOf $_ }
  Check 'coins cannot go negative' ($belowZeroStatus -eq 400) "status=$belowZeroStatus"

  $members = Invoke-RestMethod "$BaseUrl/admin/members?q=$($memberA.user.handle)" -Headers $adminHeaders -TimeoutSec 20
  $foundMember = @($members.members | Where-Object { $_.id -eq $memberA.user.id })
  Check 'admin member search' ($foundMember.Count -eq 1) "found=$($foundMember.Count)"

  $newGift = Post '/admin/gifts' $adminHeaders @{ name = "Test Khukuri $suffix"; emoji = '⭐'; price = 75; order = 12 }
  $createdGiftId = $newGift.gift.id
  Check 'admin creates gift' ($newGift.gift.price -eq 75 -and $newGift.gift.active -eq $true) `
    "key=$($newGift.gift.key)"

  $patched = Patch "/admin/gifts/$createdGiftId" $adminHeaders @{ price = 80 }
  Check 'admin edits gift' ($patched.gift.price -eq 80) "price=$($patched.gift.price)"

  $publicGifts = Invoke-RestMethod "$BaseUrl/gifts" -Headers $aHeaders -TimeoutSec 20
  Check 'new gift is live' ([bool](@($publicGifts.gifts | Where-Object { $_.id -eq $createdGiftId }))) `
    "gifts=$($publicGifts.gifts.Count)"

  Invoke-RestMethod "$BaseUrl/admin/gifts/$createdGiftId" -Method Delete -Headers $adminHeaders -TimeoutSec 20 | Out-Null
  $publicAfterDelete = Invoke-RestMethod "$BaseUrl/gifts" -Headers $aHeaders -TimeoutSec 20
  Check 'deleted gift hidden' (-not (@($publicAfterDelete.gifts | Where-Object { $_.id -eq $createdGiftId }))) `
    "gifts=$($publicAfterDelete.gifts.Count)"

  $adminGifts = Invoke-RestMethod "$BaseUrl/admin/gifts" -Headers $adminHeaders -TimeoutSec 20
  $disabled = @($adminGifts.gifts | Where-Object { $_.id -eq $createdGiftId })[0]
  Check 'admin still sees disabled gift' ($disabled -and $disabled.active -eq $false) "active=$($disabled.active)"

  $audit = Invoke-RestMethod "$BaseUrl/admin/audit?limit=200" -Headers $adminHeaders -TimeoutSec 20
  $actions = @($audit.entries | ForEach-Object { $_.action })
  $targetEntries = @($audit.entries | Where-Object { $_.target.id -eq $memberA.user.id })
  Check 'audit records actions' (
    ($actions -contains 'coins.adjust') -and
    ($actions -contains 'balance.adjust') -and
    ($actions -contains 'withdrawal.approve') -and
    ($actions -contains 'withdrawal.reject') -and
    ($actions -contains 'gift.create') -and
    ($actions -contains 'gift.deactivate')
  ) "entries=$($audit.entries.Count)"
  Check 'audit links the member' ($targetEntries.Count -ge 4) "targetEntries=$($targetEntries.Count)"
} catch {
  Fail 'unexpected error' $_.Exception.Message
  Write-Host $_.ScriptStackTrace -ForegroundColor DarkGray
} finally {
  try {
    Push-Location (Join-Path $PSScriptRoot '..\server')
    try {
      node $helperPath cleanup $script:memberAEmail $script:memberBEmail | Out-Null
    } finally {
      Pop-Location
    }
  } catch { }

  try {
    if ($createdGiftId) {
      Push-Location (Join-Path $PSScriptRoot '..\server')
      try {
        node $helperPath deleteGift $createdGiftId '-' | Out-Null
      } finally {
        Pop-Location
      }
    }
  } catch { }

  try { Remove-Item $helperPath -Force -ErrorAction SilentlyContinue } catch { }
}

Write-Host ('-' * 74)
if ($script:failed -eq 0) {
  Write-Host "All $($script:passed) checks passed." -ForegroundColor Green
  exit 0
}
Write-Host "$($script:passed) passed, $($script:failed) failed." -ForegroundColor Red
exit 1
