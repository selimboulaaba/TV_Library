# Makes "TV Library.zip" on the desktop: everything another Windows computer
# needs to run the app, including your settings (.env files with the TMDB token
# and the Atlas connection string). Keep the zip private.
# Leaves out what the other computer rebuilds itself: node_modules, builds, git.

$ErrorActionPreference = 'Stop'
$Root = Split-Path $PSScriptRoot -Parent
$Zip  = Join-Path ([Environment]::GetFolderPath('Desktop')) 'TV Library.zip'
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem

# mobile_app is the Android app (Flutter builds alone are gigabytes); the
# desktop app doesn't use it. .env.local holds a Vercel login token, not
# app settings.
$skipDirs = @('node_modules', '.git', '.claude', '.impeccable', '.build', 'dist', 'coverage', '.vercel', 'mobile_app')
$skipFiles = @('.env.local')
$rootLength = $Root.TrimEnd('\').Length + 1

function Get-Files($dir) {
    foreach ($item in Get-ChildItem -LiteralPath $dir -Force) {
        if ($item.PSIsContainer) {
            if ($skipDirs -notcontains $item.Name) { Get-Files $item.FullName }
        } elseif ($skipFiles -notcontains $item.Name) {
            $item
        }
    }
}

$files = @(Get-Files $Root)
$settings = @($files | Where-Object { $_.Name -eq '.env' } | ForEach-Object { $_.FullName.Substring($rootLength) })

Remove-Item $Zip -ErrorAction SilentlyContinue
$archive = [System.IO.Compression.ZipFile]::Open($Zip, 'Create')
try {
    foreach ($f in $files) {
        $name = 'TV Library/' + $f.FullName.Substring($rootLength).Replace('\', '/')
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $f.FullName, $name, 'Optimal') | Out-Null
    }
} finally {
    $archive.Dispose()
}

$size = '{0:N1} MB' -f ((Get-Item $Zip).Length / 1MB)
Write-Host "Made $Zip ($($files.Count) files, $size)."
Write-Host "Settings included: $($settings -join ', ')"
Write-Host 'It contains your passwords and tokens: copy it yourself (USB, your own cloud drive), do not share it.'
