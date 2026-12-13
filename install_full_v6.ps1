param(
  [string]$ProjectRoot = "D:\ofra-store-monorepo",
  [string]$SourceDir = ""
)

if (-not $SourceDir) {
  $SourceDir = Split-Path -Parent $MyInvocation.MyCommand.Path
}

$srcResolved = (Resolve-Path $SourceDir).Path.TrimEnd("\")
$dstResolved = (Resolve-Path $ProjectRoot).Path.TrimEnd("\")

$rootFiles = @(
  "ofra-customization-patch.css",
  "ofra-customization-patch.js",
  "03_sections_tags_exchange_rates.sql",
  "install_full_v6.ps1"
)

if ($srcResolved -ne $dstResolved) {
  foreach ($f in $rootFiles) {
    $s = Join-Path $srcResolved $f
    if (Test-Path $s) {
      Copy-Item -Force $s (Join-Path $dstResolved $f)
    }
  }
}

$supaDir = Join-Path $dstResolved "supabase"
New-Item -ItemType Directory -Force -Path $supaDir | Out-Null
foreach ($sqlFile in @("01_schema_and_storage.sql", "02_rls_admin_hardening.sql", "03_sections_tags_exchange_rates.sql")) {
  $sSql = Join-Path $srcResolved ("supabase\" + $sqlFile)
  if (Test-Path $sSql) {
    Copy-Item -Force $sSql (Join-Path $supaDir $sqlFile)
  }
}

@("admin", "storefront") | ForEach-Object {
  $targetDir = Join-Path $dstResolved $_
  New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
  Copy-Item -Force (Join-Path $dstResolved "ofra-customization-patch.css") (Join-Path $targetDir "ofra-customization-patch.css")
  Copy-Item -Force (Join-Path $dstResolved "ofra-customization-patch.js") (Join-Path $targetDir "ofra-customization-patch.js")

  $srcHtml = Join-Path $srcResolved ($_ + "\index.html")
  $dstHtml = Join-Path $targetDir "index.html"
  if (Test-Path $srcHtml) {
    Copy-Item -Force $srcHtml $dstHtml
  }
}

Write-Host "OFRA_FULL_V6_INSTALLED_OK"
