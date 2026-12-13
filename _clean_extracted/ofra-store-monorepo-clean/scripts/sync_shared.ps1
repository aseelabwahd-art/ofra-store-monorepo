# Copies shared\ofra-customization-patch.(js|css) into admin and storefront.
# Edit the patch ONLY in shared\, then run:  powershell -ExecutionPolicy Bypass -File scripts\sync_shared.ps1
param([string]$ProjectRoot = "")

if (-not $ProjectRoot) { $ProjectRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path) }

$js  = Join-Path $ProjectRoot "shared\ofra-customization-patch.js"
$css = Join-Path $ProjectRoot "shared\ofra-customization-patch.css"
if (-not (Test-Path $js) -or -not (Test-Path $css)) { Write-Host "shared patch files not found in $ProjectRoot" -ForegroundColor Red; exit 1 }

foreach ($site in @("admin", "storefront")) {
  Copy-Item -LiteralPath $js  -Destination (Join-Path $ProjectRoot ($site + "\js\ofra-customization-patch.js"))  -Force
  Copy-Item -LiteralPath $css -Destination (Join-Path $ProjectRoot ($site + "\css\ofra-customization-patch.css")) -Force
  Write-Host ("synced -> " + $site)
}
