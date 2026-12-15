# End-to-end test for Step 12: agencies, creator monetization and analytics.
#
# Run from the repository root against a running API:
#   powershell -ExecutionPolicy Bypass -File scripts/test-agency.ps1
#
# Creates four temporary members, then deletes them and their audit rows.

param(
  [string]$BaseUrl = 'http://localhost:4000/api'
)

$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')
$script:passed = 0
$script:failed = 0
$script:emails = @()

function Pass($name, $detail = '') {
  $script:passed++
  Write-Host ("  [OK] {0,-36} {1}" -f $name, $detail) -ForegroundColor Green
}

function Fail($name, $message) {
  $script:failed++
  Write-Host ("  [FAIL] {0,-34} {1}" -f $name, $message) -ForegroundColor Red
}

function Check($name, $condition, $detail = '') {
  if ($condition) { Pass $name $detail } else { Fail $name $detail }
}

function StatusOf($errorRecord) {
  try { return [int]$errorRecord.Exception.Response.StatusCode } catch { return 0 }
}

function ExpectStatus($name, [scriptblock]$action, [int]$expected) {
  try {
    & $action | Out-Null
    Fail $name "expected $expected, request succeeded"
  } catch {
    $status = StatusOf $_
    Check $name ($status -eq $expected) "status=$status expected=$expected"
  }
}

function Login($email, $password) {
  return Invoke-RestMethod "$BaseUrl/auth/login" -Method Post -ContentType 'application/json' `
    -Body (@{ email = $email; password = $password } | ConvertTo-Json) -TimeoutSec 20
}

function Register($name, $email, $handle) {
  return Invoke-RestMethod "$BaseUrl/auth/register" -Method Post -ContentType 'application/json' `
    -Body (@{ name = $name; email = $email; handle = $handle; password = 'Agency@123' } | ConvertTo-Json) `
    -TimeoutSec 20
}

function GetJson($path, $headers) {
  return Invoke-RestMethod "$BaseUrl$path" -Headers $headers -TimeoutSec 20
}

function Post($path, $headers, $body) {
  return Invoke-RestMethod "$BaseUrl$path" -Method Post -Headers $headers `
    -ContentType 'application/json' -Body ($body | ConvertTo-Json -Depth 5) -TimeoutSec 20
}

function Patch($path, $headers, $body) {
  return Invoke-RestMethod "$BaseUrl$path" -Method Patch -Headers $headers `
    -ContentType 'application/json' -Body ($body | ConvertTo-Json -Depth 5) -TimeoutSec 20
}

function Delete($path, $headers) {
  return Invoke-RestMethod "$BaseUrl$path" -Method Delete -Headers $headers -TimeoutSec 20
}

$helperPath = Join-Path $env:TEMP 'sathi-agency-db.js'
$env:PRISMA_CLIENT_PATH = (Join-Path $PSScriptRoot '..\node_modules\@prisma\client')
if (-not $env:DATABASE_URL) { $env:DATABASE_URL = 'file:./dev.db' }
@'
const { PrismaClient } = require(process.env.PRISMA_CLIENT_PATH);
const prisma = new PrismaClient();
const [action, ...args] = process.argv.slice(2);

(async () => {
  if (action === 'prepare') {
    const [email] = args;
    const user = await prisma.user.update({
      where: { email },
      data: {
        verified: true,
        followersCount: 180,
        followingCount: 24,
        createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
      },
    });
    for (let index = 0; index < 3; index += 1) {
      await prisma.post.create({
        data: {
          authorId: user.id,
          content: `Test analytics post ${index + 1}`,
          viewsCount: 600,
          likesCount: 20,
          commentsCount: 3,
          sharesCount: 2,
        },
      });
    }
    console.log(user.id);
  } else if (action === 'addPosts') {
    const [email, count, views, type] = args;
    const user = await prisma.user.findUnique({ where: { email } });
    for (let index = 0; index < Number(count); index += 1) {
      await prisma.post.create({
        data: {
          authorId: user.id,
          type: type || 'post',
          content: `Test task post ${index + 1}`,
          viewsCount: Number(views) || 50,
        },
      });
    }
    console.log('created');
  } else if (action === 'setAgencyPoints') {
    const [email, points] = args;
    const agency = await prisma.agency.findFirst({ where: { owner: { email } } });
    const updated = await prisma.agency.update({
      where: { id: agency.id },
      data: { points: Number(points) },
    });
    console.log(updated.points);
  } else if (action === 'clearRejection') {
    const [email] = args;
    const old = new Date(Date.now() - 12 * 24 * 60 * 60 * 1000);
    await prisma.monetizationApplication.updateMany({
      where: { user: { email }, status: 'rejected' },
      data: { reviewedAt: old, createdAt: old },
    });
    console.log('cleared');
  } else if (action === 'cleanup') {
    const users = await prisma.user.findMany({
      where: { email: { in: args } },
      select: { id: true },
    });
    const ids = users.map((user) => user.id);
    if (ids.length) {
      await prisma.adminAudit.deleteMany({ where: { targetUserId: { in: ids } } });
    }
    await prisma.user.deleteMany({ where: { email: { in: args } } });
    console.log('deleted');
  }
})()
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
'@ | Set-Content -Path $helperPath -Encoding UTF8

function Db($action, $a = '', $b = '', $c = '', $d = '') {
  Push-Location (Join-Path $PSScriptRoot '..\server')
  try {
    return node $helperPath $action $a $b $c $d
  } finally {
    Pop-Location
  }
}

Write-Host ''
Write-Host "Sathi agency / monetization test: $BaseUrl" -ForegroundColor Cyan
Write-Host ('-' * 76)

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
$emailA = "ag-a-$stamp@example.test"
$emailB = "ag-b-$stamp@example.test"
$emailC = "ag-c-$stamp@example.test"
$emailD = "ag-d-$stamp@example.test"
$emailE = "ag-e-$stamp@example.test"
$script:emails = @($emailA, $emailB, $emailC, $emailD, $emailE)

try {
  $a = Register 'Agency Owner' $emailA "agown$suffix"
  $b = Register 'Agency Member' $emailB "agmem$suffix"
  $c = Register 'Agency Helper' $emailC "aghlp$suffix"
  $d = Register 'Agency Guest' $emailD "agest$suffix"
  $e = Register 'Creator Applicant' $emailE "agapp$suffix"
  $aH = @{ Authorization = "Bearer $($a.token)" }
  $bH = @{ Authorization = "Bearer $($b.token)" }
  $cH = @{ Authorization = "Bearer $($c.token)" }
  $dH = @{ Authorization = "Bearer $($d.token)" }
  $eH = @{ Authorization = "Bearer $($e.token)" }
  Check 'temporary accounts' ([bool]$a.user.id -and [bool]$e.user.id) "A=@$($a.user.handle)"

  Db 'prepare' $emailA | Out-Null
  Db 'prepare' $emailE | Out-Null
  Pass 'creator fixtures' 'verified, 45 days old, 3 posts'

  # ── Agency profiles and membership ─────────────────────────────────────
  $list = GetJson '/agencies' $aH
  Check 'agency directory' ($list.agencies.Count -ge 3) "count=$($list.agencies.Count)"

  $created = Post '/agencies/apply' $aH @{
    name = "Test Collective $suffix"
    description = 'A temporary agency created by the Step 12 test suite.'
  }
  $agencyId = $created.agency.id
  Check 'owner creates agency' ([bool]$agencyId) "id=$agencyId"
  ExpectStatus 'second agency blocked' { Post '/agencies/apply' $aH @{ name = "Second $suffix"; description = 'Another agency attempt for the same owner.' } } 409

  $mine = GetJson '/agencies/mine' $aH
  Check 'owner sees own agency' ($mine.agency.isOwner -and $mine.agency.membersCount -eq 1) `
    "members=$($mine.agency.membersCount), canManage=$($mine.agency.canManageMembers)"
  Check 'tasks listed' ($mine.tasks.Count -eq 5) "target=$($mine.target) minClaim=$($mine.minimumClaim)"

  $joinB = Post "/agencies/$agencyId/join" $bH @{}
  Check 'member request pending' ($joinB.joined -and $joinB.pending) 'B pending'
  $mine = GetJson '/agencies/mine' $aH
  $pendingB = @($mine.agency.pendingMembers)[0]
  Check 'owner sees pending request' ($mine.agency.pendingMembers.Count -eq 1 -and [bool]$pendingB.id) `
    "memberId=$($pendingB.id)"

  ExpectStatus 'member cannot approve' { Post "/agencies/$agencyId/members/$($pendingB.id)/approve" $bH @{} } 403
  $approved = Post "/agencies/$agencyId/members/$($pendingB.id)/approve" $aH @{}
  Check 'owner approves member' ($approved.ok -eq $true) 'B approved'
  ExpectStatus 'double approval blocked' { Post "/agencies/$agencyId/members/$($pendingB.id)/approve" $aH @{} } 409

  $mineB = GetJson '/agencies/mine' $bH
  Check 'member sees agency' ($mineB.agency.myRole -eq 'member' -and $mineB.agency.myStatus -eq 'completed') `
    "role=$($mineB.agency.myRole), members=$($mineB.agency.membersCount)"

  $promoted = Patch "/agencies/$agencyId/members/$($pendingB.id)/role" $aH @{ role = 'manager' }
  Check 'owner promotes manager' ($promoted.role -eq 'manager') 'B is manager'

  Post "/agencies/$agencyId/join" $cH @{} | Out-Null
  $mine = GetJson '/agencies/mine' $aH
  $pendingC = @($mine.agency.pendingMembers)[0]
  $managerApproved = Post "/agencies/$agencyId/members/$($pendingC.id)/approve" $bH @{}
  Check 'manager approves member' ($managerApproved.ok -eq $true) 'C approved by B'
  ExpectStatus 'manager cannot change roles' { Patch "/agencies/$agencyId/members/$($pendingC.id)/role" $bH @{ role = 'member' } } 403

  Post "/agencies/$agencyId/join" $dH @{} | Out-Null
  $mine = GetJson '/agencies/mine' $aH
  $pendingD = @($mine.agency.pendingMembers)[0]
  $rejected = Post "/agencies/$agencyId/members/$($pendingD.id)/reject" $aH @{}
  Check 'owner rejects request' ($rejected.ok -eq $true) 'D rejected'
  $mineD = GetJson '/agencies/mine' $dH
  Check 'rejected member unlinked' ($null -eq $mineD.agency) 'D has no agency'
  ExpectStatus 'rejecting twice blocked' { Post "/agencies/$agencyId/members/$($pendingD.id)/reject" $aH @{} } 404

  $removed = Delete "/agencies/$agencyId/members/$($pendingC.id)" $aH
  Check 'owner removes member' ($removed.ok -eq $true) 'C removed'
  $mineC = GetJson '/agencies/mine' $cH
  Check 'removed member unlinked' ($null -eq $mineC.agency) 'C has no agency'

  Post "/agencies/$agencyId/join" $cH @{} | Out-Null
  $mine = GetJson '/agencies/mine' $aH
  $pendingC = @($mine.agency.pendingMembers)[0]
  ExpectStatus 'pending member cannot claim' { Post '/agencies/mine/tasks/posts10/claim' $cH @{} } 400
  Post "/agencies/$agencyId/members/$($pendingC.id)/approve" $aH @{} | Out-Null

  $mine = GetJson '/agencies/mine' $aH
  $ownerMember = @($mine.agency.members)[0]
  ExpectStatus 'owner cannot be removed' { Delete "/agencies/$agencyId/members/$($ownerMember.id)" $bH } 400

  $left = Post '/agencies/mine/leave' $cH @{}
  Check 'member leaves agency' ($left.ok -eq $true) 'C left'
  ExpectStatus 'owner must disband' { Post '/agencies/mine/leave' $aH @{} } 400

  # ── Weekly tasks and the agency wallet ─────────────────────────────────
  $mine = GetJson '/agencies/mine' $aH
  $postsTask = @($mine.tasks | Where-Object { $_.key -eq 'posts10' })[0]
  Check 'task progress is real' ($postsTask.progress -eq 3 -and -not $postsTask.claimable) `
    "progress=$($postsTask.progress)/$($postsTask.target)"
  ExpectStatus 'incomplete task rejected' { Post '/agencies/mine/tasks/posts10/claim' $aH @{} } 400

  Db 'addPosts' $emailA 10 150 | Out-Null
  $claim = Post '/agencies/mine/tasks/posts10/claim' $aH @{}
  Check 'task claim awards points' ($claim.awarded -eq 2 -and $claim.points -eq 2) "points=$($claim.points)"
  ExpectStatus 'duplicate task claim blocked' { Post '/agencies/mine/tasks/posts10/claim' $aH @{} } 409
  ExpectStatus 'unfinished task blocked' { Post '/agencies/mine/tasks/shorts2/claim' $aH @{} } 400

  $walletBefore = GetJson '/wallet' $aH
  ExpectStatus 'wallet below minimum' { Post '/agencies/mine/wallet/claim' $aH @{} } 400

  Db 'setAgencyPoints' $emailA 3000 | Out-Null
  $walletClaim = Post '/agencies/mine/wallet/claim' $aH @{}
  $walletAfter = GetJson '/wallet' $aH
  Check 'wallet claim paid out' ($walletClaim.claimed -eq 3000 -and $walletClaim.points -eq 0) `
    "paid=$($walletClaim.claimed)"
  Check 'payout hit the balance' ([Math]::Abs(($walletAfter.balance - $walletBefore.balance) - 3000) -lt 0.01) `
    "balance $($walletBefore.balance) -> $($walletAfter.balance)"

  Db 'setAgencyPoints' $emailA 2900 | Out-Null
  $first = Post '/agencies/mine/wallet/claim' $aH @{ idempotencyKey = 'test-agency-claim-key-1' }
  $replay = Post '/agencies/mine/wallet/claim' $aH @{ idempotencyKey = 'test-agency-claim-key-1' }
  $afterReplay = GetJson '/agencies/mine' $aH
  Check 'wallet claim idempotent' ($replay.claimed -eq $first.claimed -and $replay.replayed -eq $true) `
    "replay=$($replay.claimed)"
  Check 'replay moved no points' ($afterReplay.agency.points -eq 0) "points=$($afterReplay.agency.points)"

  $claims = GetJson '/agencies/mine/wallet/claims' $aH
  Check 'claim history recorded' ($claims.claims.Count -eq 2) "claims=$($claims.claims.Count)"

  Db 'addPosts' $emailB 2 100 | Out-Null
  $selfAnalytics = GetJson '/analytics?range=7' $aH
  $agencyAnalytics = GetJson '/analytics?range=7&scope=agency' $aH
  Check 'agency analytics scope' ($agencyAnalytics.scope -eq 'agency' -and $agencyAnalytics.metrics.postViews -ge $selfAnalytics.metrics.postViews) `
    "self=$($selfAnalytics.metrics.postViews), agency=$($agencyAnalytics.metrics.postViews)"
  ExpectStatus 'outsider cannot read agency analytics' { GetJson '/analytics?scope=agency' $dH } 403

  $disbanded = Delete '/agencies/mine' $aH
  Check 'owner disbands agency' ($disbanded.ok -eq $true) 'disbanded'
  $mineA = GetJson '/agencies/mine' $aH
  $mineB = GetJson '/agencies/mine' $bH
  Check 'members unlinked on disband' ($null -eq $mineA.agency -and $null -eq $mineB.agency) 'both clear'

  # ── Creator monetization ──────────────────────────────────────────────
  $monetization = GetJson '/monetization' $aH
  Check 'creator is eligible' ($monetization.verified -and $monetization.eligible -and $monetization.canApply) `
    "highest=$($monetization.highestTier)"
  Check 'tiers and benefits' ($monetization.tiers.Count -eq 3 -and $monetization.programme.revenueSharePercent -eq 70) `
    "tiers=$($monetization.tiers.Count)"

  $application = Post '/monetization/apply' $aH @{ note = 'Test application for Step 12.' }
  Check 'application submitted' ($application.application.status -eq 'pending') `
    "tier=$($application.application.tier)"
  ExpectStatus 'second application blocked' { Post '/monetization/apply' $aH @{} } 409

  $adminApplications = GetJson '/admin/monetization' $adminHeaders
  $adminApp = @($adminApplications.applications | Where-Object { $_.id -eq $application.application.id })[0]
  Check 'admin sees application' ([bool]$adminApp.id -and $adminApp.user.email -eq $emailA) 'visible'

  ExpectStatus 'rejection note required' {
    Patch "/admin/monetization/$($application.application.id)" $adminHeaders @{ status = 'rejected' }
  } 400

  $rejectedApp = Patch "/admin/monetization/$($application.application.id)" $adminHeaders @{
    status = 'rejected'
    note = 'Add more public uploads before reapplying.'
  }
  Check 'admin rejects with note' ($rejectedApp.ok -eq $true) 'rejected'

  $afterReject = GetJson '/monetization' $aH
  Check 'rejection shows decision' ($afterReject.status -eq 'rejected' -and [bool]$afterReject.applications[0].reviewedAt) `
    "note=$($afterReject.applications[0].decisionNote)"
  Check 'cooldown enforced' (-not $afterReject.canApply -and [bool]$afterReject.cooldownUntil) `
    "until=$($afterReject.cooldownUntil)"
  ExpectStatus 'apply during cooldown blocked' { Post '/monetization/apply' $aH @{} } 429

  Db 'clearRejection' $emailA | Out-Null
  $secondApplication = Post '/monetization/apply' $aH @{}
  Check 'reapply after cooldown' ($secondApplication.application.status -eq 'pending') 'pending again'

  $approvedApp = Patch "/admin/monetization/$($secondApplication.application.id)" $adminHeaders @{
    status = 'approved'
    tier = 'active'
    note = 'Strong analytics. Upgraded to Active.'
  }
  $active = GetJson '/monetization' $aH
  Check 'admin approves with tier' ($approvedApp.tier -eq 'active' -and $active.tier -eq 'active' -and $active.status -eq 'active') `
    "tier=$($active.tier)"
  Check 'benefits unlocked' ($active.benefits -contains 'Eligible advertisements' -and -not $active.canApply) `
    "benefits=$($active.benefits.Count)"
  ExpectStatus 'active creator cannot apply' { Post '/monetization/apply' $aH @{} } 409

  $eMon = GetJson '/monetization' $eH
  $eApp = Post '/monetization/apply' $eH @{}
  $cancelled = Delete "/monetization/applications/$($eApp.application.id)" $eH
  $eAfter = GetJson '/monetization' $eH
  Check 'creator cancels application' ($cancelled.status -eq 'cancelled' -and $eAfter.status -eq 'none' -and $eAfter.canApply) `
    "status=$($eAfter.status)"

  $tiers = GetJson '/monetization/tiers' $aH
  Check 'tier catalogue' ($tiers.tiers.Count -eq 3 -and $tiers.revenueSharePercent -eq 70) `
    "current=$($tiers.currentTier), next=$($tiers.nextTier.key)"

  # ── Analytics ─────────────────────────────────────────────────────────
  $seven = GetJson '/analytics?range=7' $aH
  Check 'seven day series' ($seven.days -eq 7 -and $seven.series.Count -eq 7) "days=$($seven.days)"
  Check 'content breakdown' ($seven.contentTypes.Count -eq 3) "types=$($seven.contentTypes.Count)"
  Check 'audience districts' ($seven.audience.Count -ge 1) "districts=$($seven.audience.Count)"
  $audienceSum = ($seven.audience | Measure-Object -Property percent -Sum).Sum
  Check 'audience percentages' ($audienceSum -ge 95 -and $audienceSum -le 105) "sum=$audienceSum"
  Check 'comparison metrics' ($null -ne $seven.deltas -and $null -ne $seven.bestDay -and $seven.metrics.engagementRate -ge 0) `
    "viewsDelta=$($seven.deltas.views)%"
  Check 'earnings in analytics' ($seven.metrics.earningsCoins -ge 0 -and $seven.metrics.followersGained -ge 0) `
    "coins=$($seven.metrics.earningsCoins)"

  $thirty = GetJson '/analytics?range=30' $aH
  $sixty = GetJson '/analytics?range=60' $aH
  $ninety = GetJson '/analytics?range=90' $aH
  Check 'range presets' ($thirty.series.Count -eq 30 -and $sixty.series.Count -eq 60 -and $ninety.series.Count -eq 90) `
    '30/60/90 days'

  $from = (Get-Date).AddDays(-9).ToString('yyyy-MM-dd')
  $to = (Get-Date).ToString('yyyy-MM-dd')
  $custom = GetJson "/analytics?range=custom&from=$from&to=$to" $aH
  Check 'custom range' ($custom.days -eq 10 -and $custom.series.Count -eq 10) "days=$($custom.days)"
  $fallback = GetJson '/analytics?range=999' $aH
  Check 'unknown range falls back' ($fallback.days -eq 7) "days=$($fallback.days)"
  $limited = GetJson '/analytics?range=7&limit=2' $aH
  Check 'top posts limit' ($limited.topPosts.Count -le 2) "top=$($limited.topPosts.Count)"

  ExpectStatus 'custom range needs both dates' { GetJson "/analytics?range=custom&from=$from" $aH } 400
  ExpectStatus 'custom range order checked' { GetJson "/analytics?range=custom&from=$to&to=$from" $aH } 400

  $empty = GetJson '/analytics?range=7' $dH
  Check 'new creator analytics' ($empty.metrics.postViews -eq 0 -and $empty.series.Count -eq 7) 'zero metrics'
} catch {
  Fail 'test run' $_.Exception.Message
} finally {
  try {
    Db 'cleanup' @($emailA, $emailB, $emailC, $emailD, $emailE) | Out-Null
    Pass 'cleanup' 'temporary members removed'
  } catch {
    Fail 'cleanup' $_.Exception.Message
  }
}

Write-Host ('-' * 76)
Write-Host ("Passed: {0}  Failed: {1}" -f $script:passed, $script:failed) -ForegroundColor Cyan
if ($script:failed -gt 0) { exit 1 }
