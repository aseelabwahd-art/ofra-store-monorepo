param(
  [string]$ProjectRoot = "D:\ofra-store-monorepo",
  [string]$SourceDir = ""
)

if (-not $SourceDir) {
  $SourceDir = Split-Path -Parent $MyInvocation.MyCommand.Path
}

$filesToSync = @(
  "ofra-customization-patch.css",
  "ofra-customization-patch.js",
  "03_sections_tags_exchange_rates.sql",
  "apply_patch.ps1"
)

foreach ($fn in $filesToSync) {
  $src = Join-Path $SourceDir $fn
  if (Test-Path $src) {
    Copy-Item -Force $src (Join-Path $ProjectRoot $fn)
  }
}

$applyScript = Join-Path $ProjectRoot "apply_patch.ps1"
powershell -ExecutionPolicy Bypass -File $applyScript -ProjectRoot $ProjectRoot -PatchSourceDir $ProjectRoot
