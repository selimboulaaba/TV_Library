# TV Library as a desktop app.
# Opens the app window right away (with a loading screen), starts MongoDB in
# Docker, the API and the site in the background, and shuts it all down when
# the last app window closes. Run install.ps1 once to get the shortcut.

$ErrorActionPreference = 'Stop'
$AppDir   = $PSScriptRoot
$Root     = Split-Path $AppDir -Parent
$Back     = Join-Path $Root 'back_library'
$Front    = Join-Path $Root 'front_library'
$Work     = Join-Path $AppDir '.build'
$Logs     = Join-Path $Work 'logs'
$WebOut   = Join-Path $Work 'web'
$AppProfile = Join-Path $env:LOCALAPPDATA 'TVLibraryApp'
$ApiPort  = 3050
$WebPort  = 4173
$WebUrl   = "http://localhost:$WebPort"
$Mongo    = 'tvlib-mongo'

New-Item -ItemType Directory -Force $Logs | Out-Null
Add-Type -AssemblyName System.Windows.Forms

function Fail($message) {
    [System.Windows.Forms.MessageBox]::Show("$message`n`nLogs: $Logs", 'TV Library', 'OK', 'Error') | Out-Null
    exit 1
}

function Test-Port($port) {
    [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Wait-For($test, $seconds, $what) {
    $deadline = (Get-Date).AddSeconds($seconds)
    while (-not (& $test)) {
        if ((Get-Date) -gt $deadline) { Fail "$what didn't start in time." }
        Start-Sleep -Milliseconds 500
    }
}

function Find-Browser {
    $candidates = @(
        "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
        "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
        "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
    )
    $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
}

# A separate browser profile makes it its own app: own window, own sign-in.
function Open-Window($url) {
    $browser = Find-Browser
    if (-not $browser) { Fail 'Microsoft Edge or Google Chrome is needed to open the app window.' }
    Start-Process $browser -ArgumentList @("--app=$url", "--user-data-dir=`"$AppProfile`"", '--no-first-run', '--no-default-browser-check', '--window-size=1440,900')
}

function Window-Open {
    $needle = 'TVLibraryApp'
    [bool](Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" | Where-Object { $_.CommandLine -like "*$needle*" })
}

# Rebuild only when the source changed since the last build.
function Needs-Build($srcDir, $stamp) {
    if (-not (Test-Path $stamp)) { return $true }
    $built = (Get-Item $stamp).LastWriteTime
    $newest = Get-ChildItem $srcDir -Recurse -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    return $newest.LastWriteTime -gt $built
}

function Run-Logged($dir, $command, $log) {
    Push-Location $dir
    cmd /c "$command > `"$log`" 2>&1"
    $code = $LASTEXITCODE
    Pop-Location
    return $code
}

# One launcher at a time: a second click just opens another window.
$created = $false
$mutex = New-Object System.Threading.Mutex($true, 'Local\TVLibraryAppLauncher', [ref]$created)
if (-not $created) {
    if (Test-Port $WebPort) { Open-Window $WebUrl }
    exit 0
}

try {
    # 1. The window first, on a loading screen that switches over when the site is up.
    $loading = ([Uri](Join-Path $AppDir 'loading.html')).AbsoluteUri + "?to=$([Uri]::EscapeDataString($WebUrl))"
    Open-Window $(if (Test-Port $WebPort) { $WebUrl } else { $loading })

    # 2. MongoDB in Docker.
    cmd /c "docker info >nul 2>&1"
    if ($LASTEXITCODE -ne 0) {
        $desktop = "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe"
        if (-not (Test-Path $desktop)) { Fail 'Docker Desktop is needed for the database and was not found.' }
        Start-Process $desktop
        Wait-For { cmd /c "docker info >nul 2>&1"; $LASTEXITCODE -eq 0 } 180 'Docker Desktop'
    }
    cmd /c "docker start $Mongo >nul 2>&1"
    if ($LASTEXITCODE -ne 0) {
        if ((Run-Logged $Root "docker run -d --name $Mongo -p 127.0.0.1:27017:27017 -v tvlib-mongo-data:/data/db mongo:7" "$Logs\mongo.log") -ne 0) { Fail 'The database container could not start.' }
    }
    Wait-For { Test-Port 27017 } 60 'MongoDB'

    $started = @()

    # 3. The API.
    if (-not (Test-Port $ApiPort)) {
        if (-not (Test-Path (Join-Path $Back 'node_modules'))) {
            if ((Run-Logged $Back 'npm install' "$Logs\api-install.log") -ne 0) { Fail 'Installing the API failed.' }
        }
        $stamp = Join-Path $Work 'api.stamp'
        if ((Needs-Build (Join-Path $Back 'src') $stamp) -or -not (Test-Path (Join-Path $Back 'dist\main.js'))) {
            if ((Run-Logged $Back 'npm run build' "$Logs\api-build.log") -ne 0) { Fail 'Building the API failed.' }
            New-Item -ItemType File -Force $stamp | Out-Null
        }
        $env:PORT = "$ApiPort"
        $env:FRONT_URL = $WebUrl
        $started += Start-Process node -ArgumentList "`"$(Join-Path $Back 'dist\main.js')`"" -WorkingDirectory $Back -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput "$Logs\api.log" -RedirectStandardError "$Logs\api-error.log"
    }

    # 4. The site, built against the local API and served as a production build.
    if (-not (Test-Port $WebPort)) {
        if (-not (Test-Path (Join-Path $Front 'node_modules'))) {
            if ((Run-Logged $Front 'npm install' "$Logs\web-install.log") -ne 0) { Fail 'Installing the site failed.' }
        }
        $stamp = Join-Path $Work 'web.stamp'
        if ((Needs-Build (Join-Path $Front 'src') $stamp) -or -not (Test-Path (Join-Path $WebOut 'index.html'))) {
            $env:VITE_BACK_URL = "http://localhost:$ApiPort"
            if ((Run-Logged $Front "npx vite build --outDir `"$WebOut`" --emptyOutDir" "$Logs\web-build.log") -ne 0) { Fail 'Building the site failed.' }
            New-Item -ItemType File -Force $stamp | Out-Null
        }
        $started += Start-Process node -ArgumentList @('node_modules/vite/bin/vite.js', 'preview', '--outDir', "`"$WebOut`"", '--port', "$WebPort", '--strictPort') `
            -WorkingDirectory $Front -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput "$Logs\web.log" -RedirectStandardError "$Logs\web-error.log"
    }

    Wait-For { Test-Port $ApiPort } 90 'The API'
    Wait-For { Test-Port $WebPort } 60 'The site'

    # 5. Stay until the last app window closes, then shut down what we started.
    Start-Sleep -Seconds 5
    $gone = 0
    while ($gone -lt 3) {
        if (Window-Open) { $gone = 0 } else { $gone++ }
        Start-Sleep -Seconds 2
    }
    $started | Where-Object { $_ -and -not $_.HasExited } | ForEach-Object { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue }
    cmd /c "docker stop $Mongo >nul 2>&1"
}
finally {
    $mutex.ReleaseMutex()
}
