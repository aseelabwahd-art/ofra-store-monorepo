param(
  [string]$ProjectRoot = "D:\ofra-store-monorepo",
  [string]$PatchSourceDir = ""
)

if (-not $PatchSourceDir) {
  $PatchSourceDir = Split-Path -Parent $MyInvocation.MyCommand.Path
}

$cssSrc = Join-Path $PatchSourceDir "ofra-customization-patch.css"
$jsSrc  = Join-Path $PatchSourceDir "ofra-customization-patch.js"

if (-not (Test-Path $cssSrc) -or -not (Test-Path $jsSrc)) {
  Write-Error "Missing ofra-customization-patch.css or ofra-customization-patch.js in $PatchSourceDir"
  exit 1
}

@("admin", "storefront") | ForEach-Object {
  $dir = Join-Path $ProjectRoot $_
  if (Test-Path $dir) {
    Copy-Item -Force $cssSrc (Join-Path $dir "ofra-customization-patch.css")
    Copy-Item -Force $jsSrc  (Join-Path $dir "ofra-customization-patch.js")
    $idx = Join-Path $dir "index.html"
    if (Test-Path $idx) {
      $html = Get-Content $idx -Raw
      if ($html -notmatch "ofra-customization-patch\.css") {
        $html = $html -replace "(?i)</head>", "<link rel=`"./ofra-customization-patch.css`" rel=`"stylesheet`" />`n</head>"
      }
      if ($_ -eq "admin" -and $html -notmatch "header-icons-customizer") {
        $html = $html -replace "(?i)</body>", "<div id=`"header-icons-customizer`"></div>`n</body>"
      }
      if ($html -notmatch "ofra-customization-patch\.js") {
        $html = $html -replace "(?i)</body>", "<script defer src=`"./ofra-customization-patch.js`"></script>`n</body>"
      }
      Set-Content -Path $idx -Value $html -NoNewline
    }
  }
}

Write-Host "OFRA_PATCH_APPLIED_OK"
