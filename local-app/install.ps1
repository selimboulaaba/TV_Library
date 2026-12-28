# One-time setup: makes the app icon from the site's favicon and adds
# "TV Library" shortcuts to the desktop and the Start menu. Safe to re-run.

$ErrorActionPreference = 'Stop'
$AppDir = $PSScriptRoot
$Root   = Split-Path $AppDir -Parent
$Work   = Join-Path $AppDir '.build'
New-Item -ItemType Directory -Force $Work | Out-Null
Add-Type -AssemblyName System.Drawing

# Files copied from a downloaded zip are marked "from the internet", which makes
# Windows warn or refuse to run the launcher. Clear that mark on the app's files.
Get-ChildItem $Root -Recurse -File -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notmatch '\\node_modules\\' } |
    Unblock-File -ErrorAction SilentlyContinue

# 1. Render favicon.svg to a 512 px PNG with headless Edge/Chrome. The image is
#    pinned to the top-left: headless windows can be wider than asked, and the
#    screenshot is cropped from the top-left corner.
$browser = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

$png = Join-Path $Work 'icon.png'
Remove-Item $png -ErrorAction SilentlyContinue
if ($browser) {
    $svg = ([Uri](Join-Path $Root 'front_library\public\favicon.svg')).AbsoluteUri
    $page = Join-Path $Work 'icon.html'
    Set-Content -Encoding utf8 $page "<!doctype html><html><body style=`"margin:0;background:transparent`"><img src=`"$svg`" style=`"display:block;width:512px;height:512px`"></body></html>"
    Start-Process $browser -Wait -WindowStyle Hidden -ArgumentList @(
        '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
        "--user-data-dir=`"$(Join-Path $Work 'icon-render')`"", '--default-background-color=00000000',
        '--window-size=512,512', "--screenshot=`"$png`"", ([Uri]$page).AbsoluteUri
    )
}

# 2. A proper multi-size .ico: 16–128 px as 32-bit bitmaps (what Explorer,
#    the taskbar and shortcuts read at small sizes) and 256 px as PNG.
function Write-Ico($sourcePng, $path) {
    $src = [System.Drawing.Bitmap]::FromFile($sourcePng)
    $entries = New-Object System.Collections.Generic.List[object]
    foreach ($s in 16, 20, 24, 32, 40, 48, 64, 128, 256) {
        $bmp = New-Object System.Drawing.Bitmap($s, $s, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'
        $g.SmoothingMode = 'HighQuality'; $g.CompositingQuality = 'HighQuality'
        $g.Clear([System.Drawing.Color]::Transparent)
        $g.DrawImage($src, 0, 0, $s, $s)
        $g.Dispose()

        $ms = New-Object IO.MemoryStream
        if ($s -eq 256) {
            $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
        } else {
            # BITMAPINFOHEADER (height doubled for the mask), BGRA rows bottom-up, empty AND mask.
            $w = New-Object IO.BinaryWriter($ms)
            $maskStride = [int]([math]::Ceiling($s / 32.0) * 4)
            $w.Write([uint32]40); $w.Write([int32]$s); $w.Write([int32]($s * 2))
            $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]0)
            $w.Write([uint32]($s * $s * 4 + $maskStride * $s))
            $w.Write([int32]0); $w.Write([int32]0); $w.Write([uint32]0); $w.Write([uint32]0)
            $data = $bmp.LockBits((New-Object System.Drawing.Rectangle(0, 0, $s, $s)), 'ReadOnly', [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
            $row = New-Object byte[] ($s * 4)
            for ($y = $s - 1; $y -ge 0; $y--) {
                [Runtime.InteropServices.Marshal]::Copy([IntPtr]($data.Scan0.ToInt64() + $y * $data.Stride), $row, 0, $row.Length)
                $w.Write($row)
            }
            $bmp.UnlockBits($data)
            $w.Write((New-Object byte[] ($maskStride * $s)))
            $w.Flush()
        }
        $bmp.Dispose()
        $entries.Add([pscustomobject]@{ Size = $s; Data = $ms.ToArray() })
    }
    $src.Dispose()

    $out = [IO.File]::Create($path)
    $w = New-Object IO.BinaryWriter($out)
    $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$entries.Count)
    $offset = 6 + 16 * $entries.Count
    foreach ($e in $entries) {
        $dim = if ($e.Size -ge 256) { 0 } else { $e.Size }
        $w.Write([byte]$dim); $w.Write([byte]$dim); $w.Write([byte]0); $w.Write([byte]0)
        $w.Write([uint16]1); $w.Write([uint16]32)
        $w.Write([uint32]$e.Data.Length); $w.Write([uint32]$offset)
        $offset += $e.Data.Length
    }
    foreach ($e in $entries) { $w.Write($e.Data) }
    $w.Close()
}

# Windows caches shortcut icons by file path, so each new icon gets a new name
# (from its content) and the old ones are removed.
$Icon = $null
if (Test-Path $png) {
    $temp = Join-Path $Work 'icon.tmp.ico'
    Write-Ico $png $temp
    $hash = (Get-FileHash $temp -Algorithm SHA256).Hash.Substring(0, 8).ToLower()
    $Icon = Join-Path $Work "tv-library-$hash.ico"
    Get-ChildItem $Work -Filter '*.ico' | Where-Object { $_.FullName -ne $temp -and $_.FullName -ne $Icon } | Remove-Item -Force
    Move-Item -Force $temp $Icon
} else {
    Write-Warning 'Could not render the icon; the shortcut will use a default one.'
}

# 3. Shortcuts that run the launcher without a console window.
$shell = New-Object -ComObject WScript.Shell
$targets = @(
    [Environment]::GetFolderPath('Desktop'),
    (Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs')
)
foreach ($folder in $targets) {
    $file = Join-Path $folder 'TV Library.lnk'
    Remove-Item $file -ErrorAction SilentlyContinue
    $link = $shell.CreateShortcut($file)
    $link.TargetPath = "$env:WINDIR\System32\wscript.exe"
    $link.Arguments = "`"$(Join-Path $AppDir 'launch.vbs')`""
    $link.WorkingDirectory = $AppDir
    $link.Description = 'Your TV Library, running on this computer'
    if ($Icon) { $link.IconLocation = "$Icon,0" }
    $link.Save()
}

# Rendering leftovers: the headless browser profile and the source image.
Remove-Item (Join-Path $Work 'icon-render'), (Join-Path $Work 'icon.html'), $png -Recurse -Force -ErrorAction SilentlyContinue

# 4. Ask Explorer to drop cached icons so the new one shows right away.
Start-Process "$env:WINDIR\System32\ie4uinit.exe" -ArgumentList '-show' -WindowStyle Hidden -Wait -ErrorAction SilentlyContinue

Write-Host "Done. Open 'TV Library' from your desktop or the Start menu."
