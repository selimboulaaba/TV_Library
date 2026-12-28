# One-time setup: makes the app icon from the site's favicon and adds
# "TV Library" shortcuts to the desktop and the Start menu.

$ErrorActionPreference = 'Stop'
$AppDir = $PSScriptRoot
$Root   = Split-Path $AppDir -Parent
$Work   = Join-Path $AppDir '.build'
$Icon   = Join-Path $Work 'TV Library.ico'
New-Item -ItemType Directory -Force $Work | Out-Null

# 1. Icon: render favicon.svg to a 256 px PNG with headless Edge/Chrome, then
#    wrap the PNG in an .ico (Windows accepts PNG data inside icons).
$browser = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

$png = Join-Path $Work 'icon.png'
if ($browser) {
    # Pin the image to the top-left at 256 px: headless windows can be wider
    # than asked, and the screenshot is cropped from the top-left corner.
    $svg = ([Uri](Join-Path $Root 'front_library\public\favicon.svg')).AbsoluteUri
    $page = Join-Path $Work 'icon.html'
    Set-Content -Encoding utf8 $page "<!doctype html><html><body style=`"margin:0;background:transparent`"><img src=`"$svg`" style=`"display:block;width:256px;height:256px`"></body></html>"
    $tmp = Join-Path $Work 'icon-render'
    Remove-Item $png -ErrorAction SilentlyContinue
    Start-Process $browser -Wait -WindowStyle Hidden -ArgumentList @(
        '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', "--user-data-dir=`"$tmp`"",
        '--default-background-color=00000000', '--window-size=256,256', "--screenshot=`"$png`"", ([Uri]$page).AbsoluteUri
    )
}

if (Test-Path $png) {
    $bytes = [IO.File]::ReadAllBytes($png)
    $stream = [IO.File]::Create($Icon)
    $w = New-Object IO.BinaryWriter($stream)
    $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]1)   # header: icon, 1 image
    $w.Write([byte]0); $w.Write([byte]0); $w.Write([byte]0); $w.Write([byte]0) # 256x256, no palette
    $w.Write([uint16]1); $w.Write([uint16]32)                         # planes, bits per pixel
    $w.Write([uint32]$bytes.Length); $w.Write([uint32]22)             # size, offset
    $w.Write($bytes)
    $w.Close()
} else {
    Write-Warning 'Could not render the icon; the shortcut will use a default one.'
}

# 2. Shortcuts that run the launcher without a console window.
$shell = New-Object -ComObject WScript.Shell
$targets = @(
    [Environment]::GetFolderPath('Desktop'),
    (Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs')
)
foreach ($folder in $targets) {
    $link = $shell.CreateShortcut((Join-Path $folder 'TV Library.lnk'))
    $link.TargetPath = "$env:WINDIR\System32\wscript.exe"
    $link.Arguments = "`"$(Join-Path $AppDir 'launch.vbs')`""
    $link.WorkingDirectory = $AppDir
    $link.Description = 'Your TV Library, running on this computer'
    if (Test-Path $Icon) { $link.IconLocation = "$Icon,0" }
    $link.Save()
}

Write-Host "Done. Open 'TV Library' from your desktop or the Start menu."
