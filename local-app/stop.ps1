# Shuts the local TV Library down by hand: closes the app windows, stops the
# API and the site, and stops the database container. Normally closing the
# app window does all of this.

$Root = Split-Path $PSScriptRoot -Parent

Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" |
    Where-Object { $_.CommandLine -like '*TVLibraryApp*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
    Where-Object { $_.CommandLine -like "*$Root*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

docker stop tvlib-mongo 2>$null | Out-Null
Write-Host 'TV Library stopped.'
