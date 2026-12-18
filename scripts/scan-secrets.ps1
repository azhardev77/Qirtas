$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $repoRoot

$patterns = @(
  @{ Name = 'SUPABASE_SERVICE_ROLE_KEY assignment'; Regex = 'SUPABASE_SERVICE_ROLE_KEY\s*=\s*[''"]?[A-Za-z0-9._\-]{8,}' },
  @{ Name = 'RESEND_API_KEY assignment'; Regex = 'RESEND_API_KEY\s*=\s*[''"]?[A-Za-z0-9._\-]{8,}' },
  @{ Name = 'Resend API key literal (re_*)'; Regex = '\bre_[A-Za-z0-9]{16,}' },
  @{ Name = 'R2_SECRET_ACCESS_KEY assignment'; Regex = 'R2_SECRET_ACCESS_KEY\s*=\s*[''"]?[A-Za-z0-9._\-/+=]{8,}' },
  @{ Name = 'UPSTASH_REDIS_REST_TOKEN assignment'; Regex = 'UPSTASH_REDIS_REST_TOKEN\s*=\s*[''"]?[A-Za-z0-9._\-=]{8,}' },
  @{ Name = 'TURNSTILE_SECRET_KEY assignment'; Regex = 'TURNSTILE_SECRET_KEY\s*=\s*[''"]?[A-Za-z0-9._\-]{8,}' },
  @{ Name = 'META_CAPI_ACCESS_TOKEN assignment'; Regex = 'META_CAPI_ACCESS_TOKEN\s*=\s*[''"]?[A-Za-z0-9._\-]{8,}' },
  @{ Name = 'CRON_SECRET assignment'; Regex = 'CRON_SECRET\s*=\s*[''"]?[A-Za-z0-9._\-]{8,}' },
  @{ Name = 'LEAD_SESSION_SECRET assignment'; Regex = 'LEAD_SESSION_SECRET\s*=\s*[''"]?[A-Za-z0-9._\-]{8,}' },
  @{ Name = 'Hardcoded JWT token'; Regex = 'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}' }
)

$hits = New-Object System.Collections.Generic.List[string]
$skipFiles = @('scripts/scan-secrets.ps1', 'pnpm-lock.yaml')
$jwtRegex = 'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}'

function Test-IsPublicAnonJwt {
  param(
    [string]$Jwt,
    [string]$ConfiguredAnonKey
  )
  if ($ConfiguredAnonKey -and ($Jwt -ne $ConfiguredAnonKey)) {
    return $false
  }
  try {
    $parts = $Jwt.Split('.')
    if ($parts.Count -ne 3) { return $false }
    $payloadB64 = $parts[1].Replace('-', '+').Replace('_', '/')
    switch ($payloadB64.Length % 4) {
      2 { $payloadB64 += '==' }
      3 { $payloadB64 += '=' }
    }
    $json = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($payloadB64))
    $claims = $json | ConvertFrom-Json
    return ($claims.role -eq 'anon')
  } catch {
    return $false
  }
}

function Scan-TextContent {
  param(
    [string]$Label,
    [string]$Content,
    [bool]$AllowPublicAnonJwt = $false
  )

  if ([string]::IsNullOrEmpty($Content)) { return }
  $lines = $Content -split "`r?`n"
  for ($i = 0; $i -lt $lines.Count; $i++) {
    $line = $lines[$i]
    foreach ($p in $patterns) {
      if ($p.Name -eq 'Hardcoded JWT token' -and $AllowPublicAnonJwt) {
        $matchesList = [regex]::Matches($line, $jwtRegex)
        foreach ($m in $matchesList) {
          if (-not (Test-IsPublicAnonJwt -Jwt $m.Value -ConfiguredAnonKey $configuredAnonKey)) {
            $hits.Add("$Label`:$($i + 1) [Non-anon JWT in client bundle]")
          }
        }
        continue
      }
      if ($line -match $p.Regex) {
        $hits.Add("$Label`:$($i + 1) [$($p.Name)]")
      }
    }
  }
}

# Load non-public local secret values (in memory only, never printed) for .next/static leak detection
$envLocalPath = Join-Path $repoRoot '.env.local'
$privateEnvValues = @()
$configuredAnonKey = ''
if (Test-Path $envLocalPath -PathType Leaf) {
  foreach ($rawLine in (Get-Content -LiteralPath $envLocalPath)) {
    $t = $rawLine.Trim()
    if (-not $t -or $t.StartsWith('#')) { continue }
    $eq = $t.IndexOf('=')
    if ($eq -le 0) { continue }
    $key = $t.Substring(0, $eq).Trim()
    $val = $t.Substring($eq + 1).Trim()
    if (($val.StartsWith('"') -and $val.EndsWith('"')) -or ($val.StartsWith("'") -and $val.EndsWith("'"))) {
      $val = $val.Substring(1, $val.Length - 2)
    }
    if ($key -eq 'NEXT_PUBLIC_SUPABASE_ANON_KEY') {
      $configuredAnonKey = $val
      continue
    }
    if ($key.StartsWith('NEXT_PUBLIC_')) { continue }
    if ($val.Length -ge 12) {
      $privateEnvValues += @{ Key = $key; Value = $val }
    }
  }
}

# 1. Tracked files
$trackedFiles = git ls-files
foreach ($relPath in $trackedFiles) {
  if ($skipFiles -contains $relPath) { continue }
  $fullPath = Join-Path $repoRoot $relPath
  if (-not (Test-Path $fullPath -PathType Leaf)) { continue }
  if ($relPath -match '\.(ico|png|jpg|jpeg|webp|woff2?|pdf|zip)$') { continue }
  $content = Get-Content -LiteralPath $fullPath -Raw -ErrorAction SilentlyContinue
  if ($null -eq $content) { continue }

  if ($relPath -eq '.env.example') {
    $nonEmptyAssignments = ($content -split "`r?`n") | Where-Object { $_ -match '^[A-Z0-9_]+=.' }
    if ($nonEmptyAssignments.Count -gt 0) {
      $hits.Add('.env.example contains non-empty assignment(s)')
    }
    continue
  }

  Scan-TextContent -Label $relPath -Content $content
}

# 2. Staged diff (added lines only)
$stagedDiff = git diff --cached -U0 -- . ':!scripts/scan-secrets.ps1' ':!pnpm-lock.yaml'
if ($stagedDiff) {
  $currentFile = 'staged-diff'
  foreach ($line in ($stagedDiff -split "`r?`n")) {
    if ($line -match '^\+\+\+\s+b/(.+)$') {
      $currentFile = $Matches[1]
      continue
    }
    if ($line -match '^\+[^\+]') {
      $addedLine = $line.Substring(1)
      foreach ($p in $patterns) {
        if ($addedLine -match $p.Regex) {
          $hits.Add("staged:$currentFile [$($p.Name)]")
        }
      }
    }
  }
}

# 3. .next/static/ (when present)
$nextStaticDir = Join-Path $repoRoot '.next\static'
if (Test-Path $nextStaticDir -PathType Container) {
  $staticFiles = Get-ChildItem -Path $nextStaticDir -Recurse -File | Where-Object {
    $_.Extension -in @('.js', '.mjs', '.css', '.json', '.txt')
  }
  foreach ($file in $staticFiles) {
    $rel = $file.FullName.Substring($repoRoot.Length + 1).Replace('\', '/')
    $content = Get-Content -LiteralPath $file.FullName -Raw -ErrorAction SilentlyContinue
    Scan-TextContent -Label $rel -Content $content -AllowPublicAnonJwt $true
    if ($null -ne $content) {
      foreach ($entry in $privateEnvValues) {
        if ($content.Contains($entry.Value)) {
          $hits.Add("$rel [Leaked private env value: $($entry.Key)]")
        }
      }
    }
  }
}

if ($hits.Count -gt 0) {
  [Console]::Error.WriteLine("Secret scan FAILED with $($hits.Count) hit(s):")
  foreach ($hit in $hits) {
    [Console]::Error.WriteLine("  - $hit")
  }
  exit 1
}

Write-Output "Secret scan passed: 0 hits across tracked files, staged diffs, and .next/static/."
