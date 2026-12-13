param(
  [string]$ProjectRoot = "",
  [switch]$DryRun,
  [switch]$CheckOnly
)

$ErrorActionPreference = "Stop"
if (-not $ProjectRoot) {
  $scriptPath = $MyInvocation.MyCommand.Path
  if ($scriptPath) {
    $ProjectRoot = Split-Path -Parent (Split-Path -Parent $scriptPath)
  } else {
    $ProjectRoot = (Get-Location).Path
  }
}

$files = @(
  @{ Src = "shared\ofra-customization-patch.js";  SubDir = "js\ofra-customization-patch.js" },
  @{ Src = "shared\ofra-customization-patch.css"; SubDir = "css\ofra-customization-patch.css" }
)

$driftFound = $false

foreach ($site in @("admin", "storefront")) {
  foreach ($item in $files) {
    $srcPath  = Join-Path $ProjectRoot $item.Src
    $destPath = Join-Path $ProjectRoot (Join-Path $site $item.SubDir)

    if (-not (Test-Path -LiteralPath $srcPath)) {
      throw "Missing source file: $srcPath"
    }

    $srcHash  = (Get-FileHash -LiteralPath $srcPath).Hash
    $destHash = if (Test-Path -LiteralPath $destPath) { (Get-FileHash -LiteralPath $destPath).Hash } else { "" }

    if ($srcHash -ne $destHash) {
      $driftFound = $true
      if ($CheckOnly) {
        Write-Host "DRIFT -> $site\$($item.SubDir)" -ForegroundColor Yellow
        continue
      }
      if ($DryRun) {
        Write-Host "[DryRun] Would sync $($item.Src) -> $site\$($item.SubDir)"
      } else {
        $destParent = Split-Path -Parent $destPath
        if (-not (Test-Path -LiteralPath $destParent)) {
          New-Item -ItemType Directory -Path $destParent -Force | Out-Null
        }
        Copy-Item -LiteralPath $srcPath -Destination $destPath -Force
      }
    }
  }

  if ($CheckOnly) { continue }
  if ($DryRun) {
    Write-Host "dry-run -> $site"
  } else {
    Write-Host "synced -> $site"
  }
}

if ($CheckOnly -and $driftFound) {
  exit 1
}
