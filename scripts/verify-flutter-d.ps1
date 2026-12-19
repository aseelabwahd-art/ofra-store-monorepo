# Run from the repository in Windows PowerShell. Confine all project tools and caches to D.
[CmdletBinding()]
param([switch]$WaitForArchive)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath "$PSScriptRoot\..").Path
if ($root -ne 'D:\ofra-store-monorepo') { throw 'Unexpected workspace' }
$work = "$root\.work"
$flutter = "$work\flutter"
$git = "$work\git\cmd"
foreach ($folder in @('tmp','profile','pub-cache','appdata','local','logs')) {
    New-Item -Path "$work\$folder" -ItemType Directory -Force | Out-Null
}
$env:TEMP = $env:TMP = $env:TMPDIR = "$work\tmp"
$env:HOME = $env:USERPROFILE = "$work\profile"
$env:HOMEDRIVE = 'D:'
$env:HOMEPATH = $env:HOME.Substring(2)
$env:APPDATA = "$work\appdata"
$env:LOCALAPPDATA = "$work\local"
$env:PUB_CACHE = "$work\pub-cache"
$env:FLUTTER_ROOT = $flutter
$env:FLUTTER_SUPPRESS_ANALYTICS = 'true'
$env:DART_SUPPRESS_ANALYTICS = 'true'
$env:CI = 'true'
$env:GIT_CONFIG_NOSYSTEM = '1'
$env:PATH = "$git;$flutter\bin;$env:SystemRoot\System32;$env:SystemRoot;$PSHOME"
if (!(Test-Path -LiteralPath "$flutter\bin\cache\dart-sdk\bin\dart.exe")) {
    $zip = "$work\flutter.zip"
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    Write-Output 'Waiting for the Flutter SDK download on D'
    $deadline = (Get-Date).AddHours(36)
    do {
        try {
            if ((Get-Item -LiteralPath $zip).Length -lt 1000000000) { throw 'Incomplete archive' }
            $check = [IO.Compression.ZipFile]::OpenRead($zip)
            try { $ready = $check.Entries.Count -gt 0 } finally { $check.Dispose() }
        } catch {
            if (!$WaitForArchive -or (Get-Date) -gt $deadline) { throw "Flutter archive unavailable or incomplete in $work" }
            if (!(Test-Path -LiteralPath $zip)) { throw 'Missing SDK archive' }
            $archive = Get-Item -LiteralPath $zip
            if ($archive.LastWriteTime -lt (Get-Date).AddMinutes(-30)) {
                try {
                    $stream = [IO.File]::Open($zip,'Open','Read','None')
                    $stream.Dispose()
                } catch [IO.IOException] {
                    $stream = $null
                }
                if ($stream) { throw 'Incomplete SDK download stopped' }
            }
            $ready = $false
            Start-Sleep -Seconds 60
        }
    } until ($ready)
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Write-Output 'Validating Flutter SDK'
    $manifest = (New-Object Net.WebClient).DownloadString('https://storage.googleapis.com/flutter_infra_release/releases/releases_windows.json') | ConvertFrom-Json
    $release = $manifest.releases | Where-Object archive -eq 'stable/windows/flutter_windows_3.50.1-stable.zip' | Select-Object -First 1
    if (!$release.sha256 -or (Get-FileHash -LiteralPath $zip).Hash -ne $release.sha256) { throw 'Invalid Flutter SDK checksum' }
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, $work)
}
if (!(Test-Path -LiteralPath "$git\git.exe")) { throw "MinGit is required in $git" }
# Never reuse machine-specific package configuration or generated files.
$source = "$work\app-$(Get-Date -Format yyyyMMdd-HHmmss)"
New-Item -Path $source -ItemType Directory | Out-Null
foreach ($item in @('lib','web','assets','test','pubspec.yaml','pubspec.lock','analysis_options.yaml')) {
    Copy-Item -LiteralPath "$root\flutter_app\$item" -Destination $source -Recurse
}
Push-Location -LiteralPath $source
try {
    $dart = "$flutter\bin\cache\dart-sdk\bin\dart.exe"
    $tool = "$flutter\bin\flutter.bat"
    if (Test-Path -LiteralPath 'D:\FlutterCache\pub-cache\hosted') {
        Copy-Item -LiteralPath 'D:\FlutterCache\pub-cache\hosted' -Destination $env:PUB_CACHE -Recurse -Force
        Copy-Item -LiteralPath 'D:\FlutterCache\pub-cache\hosted-hashes' -Destination $env:PUB_CACHE -Recurse -Force
    }
    & $tool pub get --offline --enforce-lockfile | Tee-Object "$work\logs\pub.log"
    if ($LASTEXITCODE) { & $tool pub get --enforce-lockfile }
    if ($LASTEXITCODE) { throw 'pub get failed' }
    & $dart analyze | Tee-Object "$work\logs\analyze.log"
    $analysis = $LASTEXITCODE
    & $tool test --no-pub | Tee-Object "$work\logs\tests.log"
    $tests = $LASTEXITCODE
    $defines = @()
    if ($env:SUPABASE_URL -and $env:SUPABASE_ANON_KEY) {
        $defines = @("--dart-define=STORE_READ_URL=$env:SUPABASE_URL","--dart-define=STORE_READ_ANON_KEY=$env:SUPABASE_ANON_KEY")
    }
    & $tool build web --release --no-pub @defines | Tee-Object "$work\logs\build.log"
    if ($LASTEXITCODE -or $analysis -or $tests) { throw "Check logs in $work\logs" }
    Copy-Item -Path "$source\build\web\*" -Destination (New-Item -ItemType Directory -Force -Path "$root\flutter_app\build\web").FullName -Recurse -Force
} finally {
    Pop-Location
}
