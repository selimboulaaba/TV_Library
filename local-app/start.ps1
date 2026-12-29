# TV Library as a desktop app.
# Opens the app window right away (with a loading screen), starts the API and
# the site in the background against your MongoDB Atlas database, and shuts it
# all down when the last app window closes. Run install.ps1 once for the shortcut.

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
$Config   = Join-Path $AppDir '.env' # MONGO_URI=mongodb+srv://… (git-ignored)

$PromptTitle = 'TV Library · Connect your database'

New-Item -ItemType Directory -Force $Logs | Out-Null
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
Add-Type -Namespace TVLib -Name Win -MemberDefinition @'
[DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string cls, string title);
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int cmd);
'@

# The launcher is started hidden (no console flash), and Windows applies that
# "hidden" to the first window a process shows. Spend it on a throwaway window
# so the database prompt and error messages actually appear.
$burn = New-Object System.Windows.Forms.Form
[TVLib.Win]::ShowWindow($burn.Handle, 0) | Out-Null
$burn.Dispose()

# The launcher has no console, so every message must be a window on top.
function Fail($message) {
    [System.Windows.Forms.MessageBox]::Show("$message`n`nLogs: $Logs", 'TV Library', 'OK', 'Error', 'Button1', 'DefaultDesktopOnly') | Out-Null
    exit 1
}
trap { Fail "Something went wrong while starting:`n$($_.Exception.Message)" }

function App-Icon {
    $ico = Get-ChildItem $Work -Filter 'tv-library-*.ico' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($ico) { New-Object System.Drawing.Icon($ico.FullName) }
}

function Test-Port($port) {
    [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Read-EnvValue($file, $key) {
    if (-not (Test-Path $file)) { return $null }
    foreach ($line in Get-Content $file) {
        if ($line -match "^\s*$key\s*=\s*(.+?)\s*$") { return $Matches[1].Trim('"', "'") }
    }
    return $null
}

# Asked once, then kept in local-app/.env. A real window (on top, in the
# taskbar, with the app icon) so it can't hide behind others. Cancelling quits.
function Ask-MongoUri($why) {
    while ($true) {
        $form = New-Object System.Windows.Forms.Form
        $form.Text = $PromptTitle
        $form.StartPosition = 'CenterScreen'
        $form.TopMost = $true
        $form.ShowInTaskbar = $true
        $form.FormBorderStyle = 'FixedDialog'
        $form.MaximizeBox = $false; $form.MinimizeBox = $false
        $form.Font = New-Object System.Drawing.Font('Segoe UI', 10)
        $form.ClientSize = New-Object System.Drawing.Size(540, 250)
        $icon = App-Icon; if ($icon) { $form.Icon = $icon }

        $label = New-Object System.Windows.Forms.Label
        $label.Location = New-Object System.Drawing.Point(20, 16)
        $label.Size = New-Object System.Drawing.Size(500, 100)
        $label.Text = "$why`n`nPaste your MongoDB Atlas connection string (Atlas → your cluster → Connect → Drivers). Use the same one as your deployed backend to see the same library. It's saved only on this computer."

        $box = New-Object System.Windows.Forms.TextBox
        $box.Location = New-Object System.Drawing.Point(20, 124)
        $box.Size = New-Object System.Drawing.Size(500, 28)
        $box.UseSystemPasswordChar = $true

        $show = New-Object System.Windows.Forms.CheckBox
        $show.Location = New-Object System.Drawing.Point(20, 158)
        $show.AutoSize = $true
        $show.Text = 'Show'
        $show.Add_CheckedChanged({ $box.UseSystemPasswordChar = -not $show.Checked })

        $ok = New-Object System.Windows.Forms.Button
        $ok.Text = 'Connect'; $ok.DialogResult = 'OK'
        $ok.Location = New-Object System.Drawing.Point(330, 200); $ok.Size = New-Object System.Drawing.Size(92, 32)
        $cancel = New-Object System.Windows.Forms.Button
        $cancel.Text = 'Cancel'; $cancel.DialogResult = 'Cancel'
        $cancel.Location = New-Object System.Drawing.Point(428, 200); $cancel.Size = New-Object System.Drawing.Size(92, 32)

        $form.Controls.AddRange(@($label, $box, $show, $ok, $cancel))
        $form.AcceptButton = $ok; $form.CancelButton = $cancel
        $form.Add_Shown({
            [TVLib.Win]::ShowWindow($form.Handle, 5) | Out-Null
            [TVLib.Win]::SetForegroundWindow($form.Handle) | Out-Null
            $form.Activate(); $box.Focus()
        })

        $result = $form.ShowDialog()
        $uri = $box.Text.Trim()
        $form.Dispose()
        if ($result -ne [System.Windows.Forms.DialogResult]::OK -or -not $uri) { exit 0 }
        if ($uri -match '^mongodb(\+srv)?://') {
            Set-Content -Encoding ascii $Config "MONGO_URI=$uri"
            return $uri
        }
        $why = "That doesn't look like a MongoDB connection string. It should start with mongodb+srv://"
    }
}

function Close-Window {
    Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" |
        Where-Object { $_.CommandLine -like '*TVLibraryApp*' } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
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
    # Autoplay without a click: a watch party sync starts everyone's player by itself.
    Start-Process $browser -ArgumentList @("--app=$url", "--user-data-dir=`"$AppProfile`"", '--no-first-run', '--no-default-browser-check', '--window-size=1440,900', '--autoplay-policy=no-user-gesture-required')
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
    if (Test-Port $WebPort) { Open-Window $WebUrl; exit 0 }
    # Still starting: bring the database prompt forward if that's what it's waiting on.
    $prompt = [TVLib.Win]::FindWindow($null, $PromptTitle)
    if ($prompt -ne [IntPtr]::Zero) {
        [TVLib.Win]::ShowWindow($prompt, 9) | Out-Null
        [TVLib.Win]::SetForegroundWindow($prompt) | Out-Null
        exit 0
    }
    # Still starting, with its loading window up: nothing to add.
    if (Window-Open) { exit 0 }
    # No window and no site: the last session's launcher is still winding down
    # after a Quit. Wait for it to let go, then start a fresh session.
    try { $owned = $mutex.WaitOne(20000) } catch [System.Threading.AbandonedMutexException] { $owned = $true }
    if (-not $owned) { exit 0 }
}

try {
    # 1. Which database: local-app/.env, else the backend's own .env. A local
    #    address only works if a MongoDB is actually running on this computer.
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        Start-Process 'https://nodejs.org/en/download'
        Fail "TV Library needs Node.js on this computer.`n`nThe download page is open: install the LTS version, then open TV Library again."
    }

    $MongoUri = Read-EnvValue $Config 'MONGO_URI'
    $backEnv = Join-Path $Back '.env'
    if (-not $MongoUri) {
        # The backend's .env may hold both: a local MONGO_URI and the Atlas one.
        $local = Read-EnvValue $backEnv 'MONGO_URI'
        $atlas = Read-EnvValue $backEnv 'MONGO_URI_ATLAS'
        $isLocal = $local -match '//(127\.0\.0\.1|localhost)[:/]?'
        $MongoUri = if ($local -and (-not $isLocal -or (Test-Port 27017))) { $local } elseif ($atlas) { $atlas } else { $local }
    }
    if (-not $MongoUri) {
        $MongoUri = Ask-MongoUri 'TV Library keeps your library in your MongoDB Atlas database.'
    } elseif ($MongoUri -match '//(127\.0\.0\.1|localhost)[:/]?' -and -not (Test-Port 27017)) {
        $MongoUri = Ask-MongoUri 'No database is running on this computer, so TV Library will use your MongoDB Atlas database.'
    }
    # Fail fast on a wrong address or password instead of retrying for minutes.
    if ($MongoUri -notmatch 'serverSelectionTimeoutMS') {
        $MongoUri += $(if ($MongoUri -match '\?') { '&' } else { '?' }) + 'serverSelectionTimeoutMS=10000'
    }

    # 2. The window, on a loading screen that switches over when the site is up.
    $loading = ([Uri](Join-Path $AppDir 'loading.html')).AbsoluteUri + "?to=$([Uri]::EscapeDataString($WebUrl))&api=$([Uri]::EscapeDataString("http://localhost:$ApiPort"))"
    Open-Window $(if (Test-Port $WebPort) { $WebUrl } else { $loading })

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
        $env:MONGO_URI = $MongoUri
        $env:LOCAL_APP_STOP = Join-Path $AppDir 'stop.ps1'
        Remove-Item "$Logs\api.log", "$Logs\api-error.log" -ErrorAction SilentlyContinue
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
            $env:VITE_LOCAL_APP = '1' # shows the Quit button
            if ((Run-Logged $Front "npx vite build --outDir `"$WebOut`" --emptyOutDir" "$Logs\web-build.log") -ne 0) { Fail 'Building the site failed.' }
            New-Item -ItemType File -Force $stamp | Out-Null
        }
        $started += Start-Process node -ArgumentList @('node_modules/vite/bin/vite.js', 'preview', '--outDir', "`"$WebOut`"", '--port', "$WebPort", '--strictPort') `
            -WorkingDirectory $Front -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput "$Logs\web.log" -RedirectStandardError "$Logs\web-error.log"
    }

    # The API only listens once it has reached the database; watch its log for
    # a refused connection so a bad string or a blocked IP gets a clear message.
    $deadline = (Get-Date).AddSeconds(90)
    while (-not (Test-Port $ApiPort)) {
        $log = (@("$Logs\api.log", "$Logs\api-error.log") | Where-Object { Test-Path $_ } | ForEach-Object { Get-Content $_ -Raw }) -join "`n"
        if ($log -match 'Unable to connect to the database|bad auth|Authentication failed|querySrv|ENOTFOUND|MongoParseError|whitelist|ECONNREFUSED') {
            $started | Where-Object { $_ -and -not $_.HasExited } | ForEach-Object { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue }
            Close-Window
            Remove-Item $Config -ErrorAction SilentlyContinue
            Fail ("TV Library couldn't reach your MongoDB Atlas database.`n`n" +
                "• Check the username and password in the connection string.`n" +
                "• In Atlas, open Network Access and allow your current IP address.`n`n" +
                "You'll be asked for the connection string again next time.")
        }
        if ((Get-Date) -gt $deadline) { Close-Window; Fail "The API didn't start in time." }
        Start-Sleep -Milliseconds 500
    }
    Wait-For { Test-Port $WebPort } 60 'The site'

    # 5. Stay until the last app window closes, then shut down what we started.
    Start-Sleep -Seconds 5
    $gone = 0
    while ($gone -lt 3) {
        if (Window-Open) { $gone = 0 } else { $gone++ }
        Start-Sleep -Seconds 2
    }
    $started | Where-Object { $_ -and -not $_.HasExited } | ForEach-Object { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue }
}
finally {
    if ($mutex) { $mutex.ReleaseMutex() }
}
