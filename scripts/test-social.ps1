# End-to-end test for the content & social backend:
# posts, reels feeds, comments, saves, notifications and messages.
#
# Run from the repository root:
#   powershell -ExecutionPolicy Bypass -File scripts/test-social.ps1
#
# Uses test accounts supplied through SATHI_* environment variables.
# creates (post, comment, like, save, follow, conversation, message) are
# cleaned up at the end.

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

Write-Host ''
Write-Host "Sathi social backend test: $BaseUrl" -ForegroundColor Cyan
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
$rabinHeaders = @{ Authorization = "Bearer $($rabin.token)" }
$sitaHeaders = @{ Authorization = "Bearer $($sita.token)" }
Pass 'login' "$($rabin.user.name) and $($sita.user.name)"

$postId = $null
$commentId = $null
$privateId = $null
$conversationId = $null
$messageId = $null
$followed = $false
$prefsChanged = $false
$originalPrefs = $null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'

try {
  # ── Posts & reels ─────────────────────────────────────────────────────
  $postBody = @{
    type = 'post'
    content = "Social backend test $stamp #SathiTest"
    visibility = 'public'
  } | ConvertTo-Json
  $created = Invoke-RestMethod "$BaseUrl/posts" -Method Post -Headers $rabinHeaders `
    -ContentType 'application/json' -Body $postBody -TimeoutSec 20
  $postId = $created.post.id
  Check 'create post' ($postId -and $created.post.hashtags -contains 'sathitest') "id=$postId"

  $detail = Invoke-RestMethod "$BaseUrl/posts/$postId" -Headers $sitaHeaders -TimeoutSec 20
  Check 'post detail' ($detail.post.id -eq $postId -and $detail.post.saved -eq $false) 'saved=false'

  $privateBody = @{ type = 'post'; content = "Private $stamp"; visibility = 'private' } | ConvertTo-Json
  $private = Invoke-RestMethod "$BaseUrl/posts" -Method Post -Headers $rabinHeaders `
    -ContentType 'application/json' -Body $privateBody -TimeoutSec 20
  $privateId = $private.post.id
  $privateStatus = 0
  try {
    Invoke-RestMethod "$BaseUrl/posts/$privateId" -Headers $sitaHeaders -TimeoutSec 20 | Out-Null
  } catch {
    $privateStatus = StatusOf $_
  }
  Check 'private post blocked' ($privateStatus -eq 403) "status=$privateStatus"

  $feed = Invoke-RestMethod "$BaseUrl/feed?limit=30&type=post" -Headers $sitaHeaders -TimeoutSec 20
  Check 'feed' ([bool]($feed.posts | Where-Object { $_.id -eq $postId })) "total=$($feed.total)"

  $reels = Invoke-RestMethod "$BaseUrl/reels?limit=5" -Headers $sitaHeaders -TimeoutSec 20
  Check 'reels page' ($null -ne $reels.total -and $null -ne $reels.hasMore) "total=$($reels.total)"

  # ── Comments ──────────────────────────────────────────────────────────
  $like = Invoke-RestMethod "$BaseUrl/posts/$postId/like" -Method Post -Headers $sitaHeaders -TimeoutSec 20
  Check 'like post' ($like.liked -eq $true -and $like.likesCount -ge 1) "likes=$($like.likesCount)"

  $commentBody = @{ content = "Nice one $stamp" } | ConvertTo-Json
  $comment = Invoke-RestMethod "$BaseUrl/posts/$postId/comments" -Method Post -Headers $sitaHeaders `
    -ContentType 'application/json' -Body $commentBody -TimeoutSec 20
  $commentId = $comment.comment.id
  Check 'add comment' ([bool]$commentId) "id=$commentId"

  $comments = Invoke-RestMethod "$BaseUrl/posts/$postId/comments?limit=1" -Headers $sitaHeaders -TimeoutSec 20
  Check 'comments page' ($comments.total -ge 1 -and $null -ne $comments.hasMore) "total=$($comments.total)"

  # ── Save / bookmark ───────────────────────────────────────────────────
  $saved = Invoke-RestMethod "$BaseUrl/posts/$postId/save" -Method Post -Headers $sitaHeaders -TimeoutSec 20
  Check 'save post' ($saved.saved -eq $true -and $saved.savesCount -ge 1) "saves=$($saved.savesCount)"

  $savedList = Invoke-RestMethod "$BaseUrl/posts/saved" -Headers $sitaHeaders -TimeoutSec 20
  Check 'saved list' ([bool]($savedList.posts | Where-Object { $_.id -eq $postId })) "total=$($savedList.total)"

  $detail = Invoke-RestMethod "$BaseUrl/posts/$postId" -Headers $sitaHeaders -TimeoutSec 20
  Check 'saved flag' ($detail.post.saved -eq $true) 'saved=true'

  # ── Edit ──────────────────────────────────────────────────────────────
  $editBody = @{ content = "Edited social test $stamp #SathiTest" } | ConvertTo-Json
  $edited = Invoke-RestMethod "$BaseUrl/posts/$postId" -Method Patch -Headers $rabinHeaders `
    -ContentType 'application/json' -Body $editBody -TimeoutSec 20
  Check 'edit post' ($edited.post.content -like 'Edited social test*') $edited.post.content

  # ── Following feed ────────────────────────────────────────────────────
  $profile = Invoke-RestMethod "$BaseUrl/users/$($rabin.user.handle)" -Headers $sitaHeaders -TimeoutSec 20
  if ($profile.isFollowing) {
    Pass 'already following' "@$($rabin.user.handle)"
  } else {
    $follow = Invoke-RestMethod "$BaseUrl/users/$($rabin.user.id)/follow" -Method Post `
      -Headers $sitaHeaders -TimeoutSec 20
    $followed = $follow.following
    Check 'follow creator' ($followed -eq $true) 'following=true'
  }
  $followingFeed = Invoke-RestMethod "$BaseUrl/feed?tab=following&limit=50" -Headers $sitaHeaders -TimeoutSec 20
  Check 'following feed' ([bool]($followingFeed.posts | Where-Object { $_.id -eq $postId })) "total=$($followingFeed.total)"

  # ── Notifications ─────────────────────────────────────────────────────
  $notifications = Invoke-RestMethod "$BaseUrl/notifications" -Headers $rabinHeaders -TimeoutSec 20
  $postNotifications = @($notifications.notifications | Where-Object { $_.link -eq "/post/$postId" })
  Check 'like/comment notifications' ($postNotifications.Count -ge 2) "count=$($postNotifications.Count)"

  $unread = Invoke-RestMethod "$BaseUrl/notifications/unread-count" -Headers $rabinHeaders -TimeoutSec 20
  Check 'notification unread count' ($unread.unread -ge 1) "unread=$($unread.unread)"

  if ($postNotifications.Count) {
    Invoke-RestMethod "$BaseUrl/notifications/$($postNotifications[0].id)/read" -Method Post `
      -Headers $rabinHeaders -TimeoutSec 20 | Out-Null
    $after = Invoke-RestMethod "$BaseUrl/notifications/unread-count" -Headers $rabinHeaders -TimeoutSec 20
    Check 'mark one read' ($after.unread -eq ($unread.unread - 1)) "unread=$($after.unread)"
  }

  # ── Notification preferences ──────────────────────────────────────────
  $prefs = Invoke-RestMethod "$BaseUrl/auth/me/preferences" -Headers $rabinHeaders -TimeoutSec 20
  $originalPrefs = $prefs.notificationPrefs
  $muted = @{}
  if ($originalPrefs) {
    $originalPrefs.PSObject.Properties | ForEach-Object { $muted[$_.Name] = $_.Value }
  }
  $muted['likes'] = $false
  $mutedBody = @{ notificationPrefs = $muted } | ConvertTo-Json -Depth 5
  Invoke-RestMethod "$BaseUrl/auth/me/preferences" -Method Patch -Headers $rabinHeaders `
    -ContentType 'application/json' -Body $mutedBody -TimeoutSec 20 | Out-Null
  $prefsChanged = $true

  # Toggle the like off and on again; with likes muted no new notification.
  Invoke-RestMethod "$BaseUrl/posts/$postId/like" -Method Post -Headers $sitaHeaders -TimeoutSec 20 | Out-Null
  Invoke-RestMethod "$BaseUrl/posts/$postId/like" -Method Post -Headers $sitaHeaders -TimeoutSec 20 | Out-Null
  $afterMute = Invoke-RestMethod "$BaseUrl/notifications" -Headers $rabinHeaders -TimeoutSec 20
  $likeNotes = @($afterMute.notifications | Where-Object { $_.link -eq "/post/$postId" -and $_.type -eq 'like' })
  Check 'muted likes suppressed' ($likeNotes.Count -eq 1) "like notifications=$($likeNotes.Count)"

  $restoreBody = @{ notificationPrefs = $originalPrefs } | ConvertTo-Json -Depth 5
  Invoke-RestMethod "$BaseUrl/auth/me/preferences" -Method Patch -Headers $rabinHeaders `
    -ContentType 'application/json' -Body $restoreBody -TimeoutSec 20 | Out-Null
  $prefsChanged = $false

  # ── Delete comment (post owner) ───────────────────────────────────────
  $deletedComment = Invoke-RestMethod "$BaseUrl/posts/$postId/comments/$commentId" -Method Delete `
    -Headers $rabinHeaders -TimeoutSec 20
  Check 'delete comment' ($deletedComment.ok -eq $true -and $deletedComment.commentsCount -eq 0) `
    "comments=$($deletedComment.commentsCount)"
  $commentId = $null

  # ── Messages ──────────────────────────────────────────────────────────
  $directBody = @{ userId = $rabin.user.id } | ConvertTo-Json
  $direct = Invoke-RestMethod "$BaseUrl/conversations" -Method Post -Headers $sitaHeaders `
    -ContentType 'application/json' -Body $directBody -TimeoutSec 20
  $conversationId = $direct.conversationId
  Check 'open conversation' ([bool]$conversationId) "id=$conversationId"

  $messageBody = @{ content = "Hello from the test $stamp" } | ConvertTo-Json
  $message = Invoke-RestMethod "$BaseUrl/conversations/$conversationId/messages" -Method Post `
    -Headers $sitaHeaders -ContentType 'application/json' -Body $messageBody -TimeoutSec 20
  $messageId = $message.message.id
  Check 'send message' ([bool]$messageId) "id=$messageId"

  $counts = Invoke-RestMethod "$BaseUrl/conversations/unread-count" -Headers $rabinHeaders -TimeoutSec 20
  Check 'unread messages' ($counts.messages -ge 1 -and $counts.conversations -ge 1) `
    "messages=$($counts.messages), chats=$($counts.conversations)"

  $thread = Invoke-RestMethod "$BaseUrl/conversations/$conversationId/messages?limit=10" `
    -Headers $rabinHeaders -TimeoutSec 20
  $mine = @($thread.messages | Where-Object { $_.id -eq $messageId })
  Check 'read thread' ($mine.Count -eq 1 -and $mine[0].readAt -ne $null) "messages=$($thread.messages.Count)"

  $deleted = Invoke-RestMethod "$BaseUrl/messages/$messageId" -Method Delete -Headers $sitaHeaders -TimeoutSec 20
  Check 'delete message' ($deleted.ok -eq $true) 'ok'
  $messageId = $null
} catch {
  Fail 'unexpected error' $_.Exception.Message
  Write-Host $_.ScriptStackTrace -ForegroundColor DarkGray
} finally {
  # ── Cleanup ───────────────────────────────────────────────────────────
  try {
    if ($messageId) {
      Invoke-RestMethod "$BaseUrl/messages/$messageId" -Method Delete -Headers $sitaHeaders `
        -TimeoutSec 20 | Out-Null
    }
  } catch { }

  try {
    if ($commentId) {
      Invoke-RestMethod "$BaseUrl/posts/$postId/comments/$commentId" -Method Delete `
        -Headers $rabinHeaders -TimeoutSec 20 | Out-Null
    }
  } catch { }

  try {
    Invoke-RestMethod "$BaseUrl/posts/$postId/save" -Method Post -Headers $sitaHeaders `
      -TimeoutSec 20 | Out-Null
  } catch { }

  try {
    if ($followed) {
      Invoke-RestMethod "$BaseUrl/users/$($rabin.user.id)/follow" -Method Post `
        -Headers $sitaHeaders -TimeoutSec 20 | Out-Null
    }
  } catch { }

  try {
    if ($privateId) {
      Invoke-RestMethod "$BaseUrl/posts/$privateId" -Method Delete -Headers $rabinHeaders `
        -TimeoutSec 20 | Out-Null
    }
  } catch { }

  try {
    if ($prefsChanged -and $null -ne $originalPrefs) {
      $restoreBody = @{ notificationPrefs = $originalPrefs } | ConvertTo-Json -Depth 5
      Invoke-RestMethod "$BaseUrl/auth/me/preferences" -Method Patch -Headers $rabinHeaders `
        -ContentType 'application/json' -Body $restoreBody -TimeoutSec 20 | Out-Null
    }
  } catch { }

  try {
    if ($postId) {
      $remaining = Invoke-RestMethod "$BaseUrl/notifications" -Headers $rabinHeaders -TimeoutSec 20
      @($remaining.notifications | Where-Object { $_.link -eq "/post/$postId" }) | ForEach-Object {
        try {
          Invoke-RestMethod "$BaseUrl/notifications/$($_.id)" -Method Delete `
            -Headers $rabinHeaders -TimeoutSec 20 | Out-Null
        } catch { }
      }
      Invoke-RestMethod "$BaseUrl/posts/$postId" -Method Delete -Headers $rabinHeaders `
        -TimeoutSec 20 | Out-Null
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
