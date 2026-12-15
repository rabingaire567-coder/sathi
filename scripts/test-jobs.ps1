# End-to-end test for the jobs & freelancers backend:
# job posts, applications and review, freelancer profiles, gigs and inquiries.
#
# Run from the repository root:
#   powershell -ExecutionPolicy Bypass -File scripts/test-jobs.ps1
#
# Uses test accounts supplied through SATHI_* environment variables.
# Every job, gig, inquiry, message and notification it creates is removed at
# the end.

param(
  [string]$BaseUrl = 'http://localhost:4000/api'
)

$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')
$script:passed = 0
$script:failed = 0

function Pass($name, $detail = '') {
  $script:passed++
  Write-Host ("  [OK] {0,-30} {1}" -f $name, $detail) -ForegroundColor Green
}

function Fail($name, $message) {
  $script:failed++
  Write-Host ("  [FAIL] {0,-28} {1}" -f $name, $message) -ForegroundColor Red
}

function Check($name, $condition, $detail = '') {
  if ($condition) { Pass $name $detail } else { Fail $name $detail }
}

function StatusOf($errorRecord) {
  try { return [int]$errorRecord.Exception.Response.StatusCode } catch { return 0 }
}

function Login($email, $password) {
  $body = @{ email = $email; password = $password } | ConvertTo-Json
  return Invoke-RestMethod "$BaseUrl/auth/login" -Method Post `
    -ContentType 'application/json' -Body $body -TimeoutSec 20
}

function Remove-JobNotifications($headers, $jobId) {
  try {
    $list = Invoke-RestMethod "$BaseUrl/notifications" -Headers $headers -TimeoutSec 20
    @($list.notifications | Where-Object { $_.link -eq "/jobs/$jobId" }) | ForEach-Object {
      try {
        Invoke-RestMethod "$BaseUrl/notifications/$($_.id)" -Method Delete `
          -Headers $headers -TimeoutSec 20 | Out-Null
      } catch { }
    }
  } catch { }
}

Write-Host ''
Write-Host "Sathi jobs & freelancers test: $BaseUrl" -ForegroundColor Cyan
Write-Host ('-' * 68)

try {
  $health = Invoke-RestMethod "$BaseUrl/health" -TimeoutSec 20
  Pass 'health' "v$($health.version), $($health.database)"
} catch {
  Fail 'health' $_.Exception.Message
  throw
}

$rabin = Login $env:SATHI_CREATOR_EMAIL $env:SATHI_CREATOR_PASSWORD
$sita = Login $env:SATHI_MEMBER_EMAIL $env:SATHI_MEMBER_PASSWORD
$admin = Login $env:SATHI_ADMIN_EMAIL $env:SATHI_ADMIN_PASSWORD
$rabinHeaders = @{ Authorization = "Bearer $($rabin.token)" }
$sitaHeaders = @{ Authorization = "Bearer $($sita.token)" }
$adminHeaders = @{ Authorization = "Bearer $($admin.token)" }
Pass 'login' "$($rabin.user.name), $($sita.user.name), $($admin.user.name)"

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$jobId = $null
$closedJobId = $null
$gigId = $null
$draftGigId = $null
$inquiryId = $null
$inquiryMessageId = $null
$inquiryConversationId = $null
$notifyJobIds = @()

try {
  # ── Job board ─────────────────────────────────────────────────────────
  $jobBody = @{
    title = "Community manager $stamp"
    company = 'Sathi Test Studio'
    location = 'Kathmandu'
    type = 'Contract'
    salary = 'NPR 40,000 / month'
    description = 'Run our community channels, plan weekly content and report on growth every month.'
    requirements = 'One year of social media experience and strong written Nepali and English.'
  } | ConvertTo-Json
  $created = Invoke-RestMethod "$BaseUrl/jobs" -Method Post -Headers $rabinHeaders `
    -ContentType 'application/json' -Body $jobBody -TimeoutSec 20
  $jobId = $created.job.id
  $notifyJobIds += $jobId
  Check 'create job' ([bool]$jobId -and $created.job.active -eq $true) "id=$jobId"

  $list = Invoke-RestMethod "$BaseUrl/jobs?q=$stamp" -Headers $sitaHeaders -TimeoutSec 20
  Check 'search jobs' ([bool]($list.jobs | Where-Object { $_.id -eq $jobId })) "total=$($list.total)"

  $detail = Invoke-RestMethod "$BaseUrl/jobs/$jobId" -Headers $sitaHeaders -TimeoutSec 20
  Check 'job detail' ($detail.job.viewsCount -ge 1 -and $detail.job.applied -eq $false) `
    "views=$($detail.job.viewsCount)"

  $applyBody = @{ coverLetter = "I would love to help. Test $stamp" } | ConvertTo-Json
  $application = Invoke-RestMethod "$BaseUrl/jobs/$jobId/apply" -Method Post -Headers $sitaHeaders `
    -ContentType 'application/json' -Body $applyBody -TimeoutSec 20
  Check 'apply to job' ([bool]$application.application.id -and $application.application.status -eq 'pending') `
    "status=$($application.application.status)"

  $duplicateStatus = 0
  try {
    Invoke-RestMethod "$BaseUrl/jobs/$jobId/apply" -Method Post -Headers $sitaHeaders `
      -ContentType 'application/json' -Body $applyBody -TimeoutSec 20 | Out-Null
  } catch { $duplicateStatus = StatusOf $_ }
  Check 'duplicate apply blocked' ($duplicateStatus -eq 409) "status=$duplicateStatus"

  $ownStatus = 0
  try {
    Invoke-RestMethod "$BaseUrl/jobs/$jobId/apply" -Method Post -Headers $rabinHeaders `
      -ContentType 'application/json' -Body $applyBody -TimeoutSec 20 | Out-Null
  } catch { $ownStatus = StatusOf $_ }
  Check 'own job apply blocked' ($ownStatus -eq 400) "status=$ownStatus"

  $mine = Invoke-RestMethod "$BaseUrl/jobs/mine/applications" -Headers $sitaHeaders -TimeoutSec 20
  $mineApplication = @($mine.applications | Where-Object { $_.job.id -eq $jobId })
  Check 'my applications' ($mineApplication.Count -eq 1 -and $mineApplication[0].status -eq 'pending') `
    "count=$($mineApplication.Count)"

  $posted = Invoke-RestMethod "$BaseUrl/jobs/mine/posted" -Headers $rabinHeaders -TimeoutSec 20
  $postedJob = @($posted.jobs | Where-Object { $_.id -eq $jobId })
  Check 'my posted jobs' ($postedJob.Count -eq 1 -and $postedJob[0].applications.Count -eq 1) `
    "applicants=$($postedJob[0].applications.Count)"

  $forbiddenStatus = 0
  try {
    Invoke-RestMethod "$BaseUrl/jobs/$jobId/applications" -Headers $sitaHeaders -TimeoutSec 20 | Out-Null
  } catch { $forbiddenStatus = StatusOf $_ }
  Check 'applicants private' ($forbiddenStatus -eq 403) "status=$forbiddenStatus"

  $applicants = Invoke-RestMethod "$BaseUrl/jobs/$jobId/applications" -Headers $rabinHeaders -TimeoutSec 20
  $applicant = @($applicants.applications | Where-Object { $_.user.id -eq $sita.user.id })
  Check 'poster sees applicants' ($applicant.Count -eq 1 -and $applicant[0].status -eq 'pending') `
    "total=$($applicants.total)"

  $statusBody = @{ status = 'shortlisted' } | ConvertTo-Json
  $reviewed = Invoke-RestMethod "$BaseUrl/jobs/$jobId/applications/$($applicant[0].id)" -Method Patch `
    -Headers $rabinHeaders -ContentType 'application/json' -Body $statusBody -TimeoutSec 20
  Check 'review applicant' ($reviewed.application.status -eq 'shortlisted') `
    "status=$($reviewed.application.status)"

  $mine = Invoke-RestMethod "$BaseUrl/jobs/mine/applications" -Headers $sitaHeaders -TimeoutSec 20
  $mineApplication = @($mine.applications | Where-Object { $_.job.id -eq $jobId })
  Check 'status reaches applicant' ($mineApplication[0].status -eq 'shortlisted') `
    "status=$($mineApplication[0].status)"

  $withdrawReviewed = 0
  try {
    Invoke-RestMethod "$BaseUrl/jobs/$jobId/apply" -Method Delete -Headers $sitaHeaders -TimeoutSec 20 | Out-Null
  } catch { $withdrawReviewed = StatusOf $_ }
  Check 'reviewed cannot withdraw' ($withdrawReviewed -eq 409) "status=$withdrawReviewed"

  $sitaNotes = Invoke-RestMethod "$BaseUrl/notifications" -Headers $sitaHeaders -TimeoutSec 20
  $statusNotes = @($sitaNotes.notifications | Where-Object { $_.link -eq "/jobs/$jobId" -and $_.type -eq 'job_status' })
  Check 'status notification' ($statusNotes.Count -ge 1) "count=$($statusNotes.Count)"

  $editStatus = 0
  try {
    Invoke-RestMethod "$BaseUrl/jobs/$jobId" -Method Patch -Headers $sitaHeaders `
      -ContentType 'application/json' -Body (@{ salary = 'NPR 1' } | ConvertTo-Json) -TimeoutSec 20 | Out-Null
  } catch { $editStatus = StatusOf $_ }
  Check 'only poster edits' ($editStatus -eq 403) "status=$editStatus"

  $closeBody = @{ active = $false; salary = 'NPR 45,000 / month' } | ConvertTo-Json
  $closed = Invoke-RestMethod "$BaseUrl/jobs/$jobId" -Method Patch -Headers $rabinHeaders `
    -ContentType 'application/json' -Body $closeBody -TimeoutSec 20
  Check 'close job' ($closed.job.active -eq $false -and $closed.job.salary -like 'NPR 45*') `
    "active=$($closed.job.active)"

  $closedApply = 0
  try {
    Invoke-RestMethod "$BaseUrl/jobs/$jobId/apply" -Method Post -Headers $adminHeaders `
      -ContentType 'application/json' -Body $applyBody -TimeoutSec 20 | Out-Null
  } catch { $closedApply = StatusOf $_ }
  Check 'closed job rejects apply' ($closedApply -eq 409) "status=$closedApply"

  # ── Withdraw a pending application ────────────────────────────────────
  $closedJobId = $null
  $second = Invoke-RestMethod "$BaseUrl/jobs" -Method Post -Headers $rabinHeaders `
    -ContentType 'application/json' -Body (@{
      title = "Photographer $stamp"
      company = 'Sathi Test Studio'
      location = 'Pokhara'
      type = 'Freelance'
      salary = 'NPR 8,000 / shoot'
      description = 'Shoot a one-day brand campaign around Pokhara and deliver 30 edited photos.'
    } | ConvertTo-Json) -TimeoutSec 20
  $closedJobId = $second.job.id
  $notifyJobIds += $closedJobId
  Invoke-RestMethod "$BaseUrl/jobs/$closedJobId/apply" -Method Post -Headers $sitaHeaders `
    -ContentType 'application/json' -Body $applyBody -TimeoutSec 20 | Out-Null
  $withdrawn = Invoke-RestMethod "$BaseUrl/jobs/$closedJobId/apply" -Method Delete `
    -Headers $sitaHeaders -TimeoutSec 20
  Check 'withdraw pending' ($withdrawn.ok -eq $true) 'ok'

  $applicants = Invoke-RestMethod "$BaseUrl/jobs/$closedJobId/applications" -Headers $rabinHeaders -TimeoutSec 20
  Check 'withdraw removes applicant' ($applicants.total -eq 0) "total=$($applicants.total)"

  $deleteStatus = 0
  try {
    Invoke-RestMethod "$BaseUrl/jobs/$closedJobId" -Method Delete -Headers $sitaHeaders -TimeoutSec 20 | Out-Null
  } catch { $deleteStatus = StatusOf $_ }
  Check 'only poster deletes' ($deleteStatus -eq 403) "status=$deleteStatus"

  # ── Freelancers & gigs ────────────────────────────────────────────────
  $directory = Invoke-RestMethod "$BaseUrl/freelancers?q=Rabin" -Headers $sitaHeaders -TimeoutSec 20
  Check 'freelancer directory' ([bool]($directory.freelancers | Where-Object { $_.handle -eq 'rabingaire' })) `
    "total=$($directory.total)"

  $profile = Invoke-RestMethod "$BaseUrl/freelancers/rabingaire" -Headers $sitaHeaders -TimeoutSec 20
  Check 'freelancer profile' ($profile.user.handle -eq 'rabingaire' -and $profile.profile.specialization) `
    "gigs=$($profile.gigs.Count)"

  $gigBody = @{
    title = "Brand logo design $stamp"
    description = 'A complete logo package: three concepts, two revision rounds and final source files.'
    price = 5000
    deliveryDays = 5
    skills = @('Logo design', 'Branding')
    status = 'published'
  } | ConvertTo-Json
  $gig = Invoke-RestMethod "$BaseUrl/gigs" -Method Post -Headers $rabinHeaders `
    -ContentType 'application/json' -Body $gigBody -TimeoutSec 20
  $gigId = $gig.gig.id
  Check 'create gig' ([bool]$gigId -and $gig.gig.status -eq 'published') "id=$gigId"

  $gigList = Invoke-RestMethod "$BaseUrl/gigs?q=$stamp" -Headers $sitaHeaders -TimeoutSec 20
  Check 'search gigs' ([bool]($gigList.gigs | Where-Object { $_.id -eq $gigId })) "total=$($gigList.total)"

  $gigDetail = Invoke-RestMethod "$BaseUrl/gigs/$gigId" -Headers $sitaHeaders -TimeoutSec 20
  Check 'gig detail' ($gigDetail.gig.viewsCount -ge 1 -and $gigDetail.gig.mine -eq $false) `
    "views=$($gigDetail.gig.viewsCount)"

  $gigEditStatus = 0
  try {
    Invoke-RestMethod "$BaseUrl/gigs/$gigId" -Method Patch -Headers $sitaHeaders `
      -ContentType 'application/json' -Body (@{ price = 1 } | ConvertTo-Json) -TimeoutSec 20 | Out-Null
  } catch { $gigEditStatus = StatusOf $_ }
  Check 'only owner edits gig' ($gigEditStatus -eq 403) "status=$gigEditStatus"

  $gigEdit = Invoke-RestMethod "$BaseUrl/gigs/$gigId" -Method Patch -Headers $rabinHeaders `
    -ContentType 'application/json' -Body (@{ price = 6500 } | ConvertTo-Json) -TimeoutSec 20
  Check 'edit gig' ($gigEdit.gig.price -eq 6500) "price=$($gigEdit.gig.price)"

  $inquiryBody = @{ message = "Hi Rabin, can we start this week? $stamp" } | ConvertTo-Json
  $inquiry = Invoke-RestMethod "$BaseUrl/gigs/$gigId/inquire" -Method Post -Headers $sitaHeaders `
    -ContentType 'application/json' -Body $inquiryBody -TimeoutSec 20
  $inquiryId = $inquiry.inquiry.id
  $inquiryMessageId = $inquiry.messageId
  $inquiryConversationId = $inquiry.conversationId
  Check 'gig inquiry' ([bool]$inquiryId -and [bool]$inquiryConversationId) `
    "conversation=$inquiryConversationId"

  $inquiries = Invoke-RestMethod "$BaseUrl/freelancer/inquiries" -Headers $rabinHeaders -TimeoutSec 20
  $mineInquiry = @($inquiries.inquiries | Where-Object { $_.id -eq $inquiryId })
  Check 'freelancer inquiries' ($mineInquiry.Count -eq 1 -and $mineInquiry[0].buyer.id -eq $sita.user.id) `
    "count=$($mineInquiry.Count)"

  $gigDetail = Invoke-RestMethod "$BaseUrl/gigs/$gigId" -Headers $rabinHeaders -TimeoutSec 20
  Check 'gig inquiry count' ($gigDetail.gig.inquiriesCount -ge 1 -and $gigDetail.gig.ordersCount -ge 1) `
    "inquiries=$($gigDetail.gig.inquiriesCount)"

  $draft = Invoke-RestMethod "$BaseUrl/gigs" -Method Post -Headers $rabinHeaders `
    -ContentType 'application/json' -Body (@{
      title = "Draft gig $stamp"
      description = 'This one is still a draft and must stay private until it is published.'
      price = 3000
      deliveryDays = 3
      status = 'draft'
    } | ConvertTo-Json) -TimeoutSec 20
  $draftGigId = $draft.gig.id
  $draftStatus = 0
  try {
    Invoke-RestMethod "$BaseUrl/gigs/$draftGigId" -Headers $sitaHeaders -TimeoutSec 20 | Out-Null
  } catch { $draftStatus = StatusOf $_ }
  Check 'draft gig private' ($draftStatus -eq 404) "status=$draftStatus"

  $dismissStatus = 0
  try {
    Invoke-RestMethod "$BaseUrl/freelancer/inquiries/$inquiryId" -Method Delete `
      -Headers $sitaHeaders -TimeoutSec 20 | Out-Null
  } catch { $dismissStatus = StatusOf $_ }
  Check 'only freelancer dismisses' ($dismissStatus -eq 403) "status=$dismissStatus"

  # ── Notifications ─────────────────────────────────────────────────────
  $rabinNotes = Invoke-RestMethod "$BaseUrl/notifications" -Headers $rabinHeaders -TimeoutSec 20
  $inquiryNotes = @($rabinNotes.notifications | Where-Object { $_.type -eq 'gig_inquiry' -and $_.link -eq "/messages/$inquiryConversationId" })
  Check 'inquiry notification' ($inquiryNotes.Count -ge 1) "count=$($inquiryNotes.Count)"

  $dismissed = Invoke-RestMethod "$BaseUrl/freelancer/inquiries/$inquiryId" -Method Delete `
    -Headers $rabinHeaders -TimeoutSec 20
  Check 'dismiss inquiry' ($dismissed.ok -eq $true) 'ok'
  $inquiryId = $null

  $deletedGig = Invoke-RestMethod "$BaseUrl/gigs/$draftGigId" -Method Delete -Headers $rabinHeaders -TimeoutSec 20
  Check 'delete draft gig' ($deletedGig.ok -eq $true) 'ok'
  $draftGigId = $null

  $deletedGig = Invoke-RestMethod "$BaseUrl/gigs/$gigId" -Method Delete -Headers $rabinHeaders -TimeoutSec 20
  Check 'delete gig' ($deletedGig.ok -eq $true) 'ok'
  $gigId = $null

  $deletedJob = Invoke-RestMethod "$BaseUrl/jobs/$closedJobId" -Method Delete -Headers $rabinHeaders -TimeoutSec 20
  Check 'delete job' ($deletedJob.ok -eq $true) 'ok'
  $closedJobId = $null

  $deletedJob = Invoke-RestMethod "$BaseUrl/jobs/$jobId" -Method Delete -Headers $rabinHeaders -TimeoutSec 20
  Check 'delete reviewed job' ($deletedJob.ok -eq $true) 'ok'
  $jobId = $null
} catch {
  Fail 'unexpected error' $_.Exception.Message
  Write-Host $_.ScriptStackTrace -ForegroundColor DarkGray
} finally {
  # ── Cleanup ───────────────────────────────────────────────────────────
  try {
    if ($inquiryMessageId) {
      Invoke-RestMethod "$BaseUrl/messages/$inquiryMessageId" -Method Delete `
        -Headers $sitaHeaders -TimeoutSec 20 | Out-Null
    }
  } catch { }

  try {
    if ($inquiryId) {
      Invoke-RestMethod "$BaseUrl/freelancer/inquiries/$inquiryId" -Method Delete `
        -Headers $rabinHeaders -TimeoutSec 20 | Out-Null
    }
  } catch { }

  foreach ($gig in @($draftGigId, $gigId)) {
    try {
      if ($gig) {
        Invoke-RestMethod "$BaseUrl/gigs/$gig" -Method Delete -Headers $rabinHeaders -TimeoutSec 20 | Out-Null
      }
    } catch { }
  }

  foreach ($job in @($closedJobId, $jobId)) {
    try {
      if ($job) {
        Invoke-RestMethod "$BaseUrl/jobs/$job" -Method Delete -Headers $rabinHeaders -TimeoutSec 20 | Out-Null
      }
    } catch { }
  }

  foreach ($job in $notifyJobIds) {
    if ($job) {
      Remove-JobNotifications $rabinHeaders $job
      Remove-JobNotifications $sitaHeaders $job
      Remove-JobNotifications $adminHeaders $job
    }
  }

  try {
    if ($inquiryConversationId) {
      foreach ($headers in @($rabinHeaders, $sitaHeaders)) {
        $notes = Invoke-RestMethod "$BaseUrl/notifications" -Headers $headers -TimeoutSec 20
        @($notes.notifications | Where-Object { $_.link -eq "/messages/$inquiryConversationId" }) | ForEach-Object {
          try {
            Invoke-RestMethod "$BaseUrl/notifications/$($_.id)" -Method Delete `
              -Headers $headers -TimeoutSec 20 | Out-Null
          } catch { }
        }
      }
    }
  } catch { }
}

Write-Host ('-' * 68)
if ($script:failed -eq 0) {
  Write-Host "All $($script:passed) checks passed." -ForegroundColor Green
  exit 0
}
Write-Host "$($script:passed) passed, $($script:failed) failed." -ForegroundColor Red
exit 1
