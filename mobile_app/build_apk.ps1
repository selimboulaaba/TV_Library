# Builds the Android app (an .apk you can install on any Android phone).
#
#   .\build_apk.ps1 -ApiUrl https://your-backend.example.com
#
# -ApiUrl   your deployed backend (can also be changed later in the app,
#           on the sign-in screen → Server)
# The TMDB token is read from front_library/.env (VITE_TOKEN_TMDB), and the
# optional TURN relay for calls from front_library/.env (VITE_TURN_*).
# The result is copied to mobile_app/TV-Library.apk.

param(
    [Parameter(Mandatory = $true)][string]$ApiUrl,
    [switch]$DebugBuild
)

$ErrorActionPreference = 'Stop'
$App = $PSScriptRoot
$FrontEnv = Join-Path (Split-Path $App -Parent) 'front_library\.env'

function Read-EnvValue($file, $key) {
    if (-not (Test-Path $file)) { return '' }
    foreach ($line in Get-Content $file) {
        if ($line -match "^\s*$key\s*=\s*(.+?)\s*$") { return $Matches[1].Trim('"', "'") }
    }
    return ''
}

$token = Read-EnvValue $FrontEnv 'VITE_TOKEN_TMDB'
if (-not $token) { throw "No VITE_TOKEN_TMDB in $FrontEnv. The app needs it for posters and search." }

$defines = @(
    "--dart-define=API_URL=$($ApiUrl.TrimEnd('/'))",
    "--dart-define=TMDB_TOKEN=$token"
)
foreach ($pair in @(@('TURN_URLS', 'VITE_TURN_URLS'), @('TURN_USERNAME', 'VITE_TURN_USERNAME'), @('TURN_CREDENTIAL', 'VITE_TURN_CREDENTIAL'))) {
    $value = Read-EnvValue $FrontEnv $pair[1]
    if ($value) { $defines += "--dart-define=$($pair[0])=$value" }
}

Push-Location $App
try {
    $mode = if ($DebugBuild) { '--debug' } else { '--release' }
    # Flutter prints warnings on stderr; judge by the exit code, not the output.
    $ErrorActionPreference = 'Continue'
    flutter build apk $mode @defines
    $code = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($code -ne 0) { throw 'The build failed (see above).' }
    $built = if ($DebugBuild) { 'build\app\outputs\flutter-apk\app-debug.apk' } else { 'build\app\outputs\flutter-apk\app-release.apk' }
    Copy-Item $built (Join-Path $App 'TV-Library.apk') -Force
    Write-Host "`nDone: $(Join-Path $App 'TV-Library.apk')" -ForegroundColor Green
    Write-Host 'Send it to your phone and open it to install (allow installing from this source when asked).'
} finally {
    Pop-Location
}
