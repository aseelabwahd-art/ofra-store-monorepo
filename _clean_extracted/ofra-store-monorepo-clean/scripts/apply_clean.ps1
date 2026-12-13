# OFRA STORE - apply the clean package onto the live project.
# Nothing is deleted: duplicates and overwritten files are moved/copied into <project>\_archive\cleanup_<time>\
# Usage (from the extracted package folder):
#   powershell -ExecutionPolicy Bypass -File scripts\apply_clean.ps1 -DryRun     # preview only
#   powershell -ExecutionPolicy Bypass -File scripts\apply_clean.ps1             # apply
param(
  [string]$ProjectRoot = "D:\ofra-store-monorepo",
  [switch]$DryRun
)

$pkg = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$ts = Get-Date -Format "yyyyMMdd_HHmmss"
$archive = Join-Path $ProjectRoot ("_archive\cleanup_" + $ts)

if (-not (Test-Path $ProjectRoot)) { Write-Host "Project not found: $ProjectRoot" -ForegroundColor Red; exit 1 }
if (-not (Test-Path (Join-Path $pkg "admin\index.html"))) { Write-Host "Run this script from the extracted clean package (scripts\apply_clean.ps1)." -ForegroundColor Red; exit 1 }
if ($pkg.TrimEnd('\') -eq $ProjectRoot.TrimEnd('\')) { Write-Host "Package folder and project folder are the same. Extract the package somewhere else." -ForegroundColor Red; exit 1 }

function Say($m) { if ($DryRun) { Write-Host ("[dry-run] " + $m) } else { Write-Host $m } }

function Archive-Item([string]$root, [string]$rel, [string]$bucket) {
  $src = Join-Path $root $rel
  if (-not (Test-Path $src)) { return }
  $dst = Join-Path (Join-Path $archive $bucket) $rel
  Say ("archive  " + $rel)
  if ($DryRun) { return }
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dst) | Out-Null
  Move-Item -LiteralPath $src -Destination $dst -Force
}

function Backup-Copy([string]$rel) {
  $src = Join-Path $ProjectRoot $rel
  if (-not (Test-Path $src)) { return }
  $dst = Join-Path (Join-Path $archive "overwritten") $rel
  if ($DryRun) { return }
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dst) | Out-Null
  Copy-Item -LiteralPath $src -Destination $dst -Force
}

Write-Host "Project : $ProjectRoot"
Write-Host "Package : $pkg"
Write-Host "Archive : $archive"
if ($DryRun) { Write-Host "DRY RUN - no file will be changed." -ForegroundColor Yellow }
Write-Host ""

# 0) git safety snapshot (does nothing if git is missing or there is nothing to commit)
if ((-not $DryRun) -and (Test-Path (Join-Path $ProjectRoot ".git")) -and (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "git: committing a safety snapshot..."
  & git -C $ProjectRoot add -A 2>&1 | Out-Null
  & git -C $ProjectRoot commit -m ("snapshot before cleanup " + $ts) 2>&1 | Out-Null
}

# 1) back up every live file that the package will overwrite
$filesToOverwrite = @()
foreach ($f in (Get-ChildItem -Path $pkg -Recurse -File)) {
  $rel = $f.FullName.Substring($pkg.TrimEnd('\').Length + 1)
  $filesToOverwrite += $rel
}
foreach ($rel in $filesToOverwrite) { Backup-Copy $rel }

# 2) move duplicates and stray files into the archive (nothing is deleted)
$rootStrays = @(
  "apply_patch.ps1", "install_full_v6.ps1", "sync_and_update.ps1",
  "prepare_folders.bat", "prepare_folders.sh", "STRUCTURE_GUIDE.txt", "README_UPDATE.txt",
  "ofra-customization-patch.css", "ofra-customization-patch.js", "03_sections_tags_exchange_rates.sql",
  "admin_and_storefront_patch", "_backups"
)
foreach ($rel in $rootStrays) { Archive-Item $ProjectRoot $rel "root_strays" }

$adminStrays = @(
  "admin\admin_2.css", "admin\config_2.js", "admin\customers_2.js", "admin\index_3.html",
  "admin\orders_2.js", "admin\payments_2.js", "admin\products_2.js", "admin\products-variants-bulk_2.js",
  "admin\ofra-customization-patch.css", "admin\ofra-customization-patch.js",
  "admin\ofra-customization-patch_4.css", "admin\ofra-customization-patch_4.js",
  "admin\js\products-variants-bulk.js", "admin\js\settings-footer-policies.js", "admin\js\storefront-banners-brands.js"
)
foreach ($rel in $adminStrays) { Archive-Item $ProjectRoot $rel "admin_duplicates" }

foreach ($rel in @("storefront\ofra-customization-patch.css", "storefront\ofra-customization-patch.js")) { Archive-Item $ProjectRoot $rel "storefront_duplicates" }
Archive-Item $ProjectRoot "flutter_app\backup_storefront_20261212_015849" "flutter_strays"

# folders created next to the project by the old prepare_folders.bat (missing backslash)
$parent = Split-Path -Parent $ProjectRoot
$leaf = Split-Path -Leaf $ProjectRoot
foreach ($suffix in @("admin", "flutter_app", "storefront", "supabase")) {
  Archive-Item $parent ($leaf + $suffix) "stray_folders_next_to_project"
}

# 3) copy the clean files in (flutter_app is never touched)
Write-Host ""
foreach ($rel in $filesToOverwrite) {
  $src = Join-Path $pkg $rel
  $dst = Join-Path $ProjectRoot $rel
  Say ("write    " + $rel)
  if ($DryRun) { continue }
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dst) | Out-Null
  Copy-Item -LiteralPath $src -Destination $dst -Force
}

Write-Host ""
if ($DryRun) {
  Write-Host "Dry run finished. Run again without -DryRun to apply." -ForegroundColor Yellow
} else {
  Write-Host "Done. Old copies are in: $archive" -ForegroundColor Green
  Write-Host "Next: 1) Supabase SQL Editor: run supabase\00_schema_check.sql and send the result."
  Write-Host "      2) Then run supabase\03_... and supabase\04_... (safe to repeat)."
  Write-Host "      3) Open admin\index.html and storefront\index.html and test (see README.md)."
}
