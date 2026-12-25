# Puts a Nibras shortcut, with its icon, on the desktop.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$desktop = [Environment]::GetFolderPath("Desktop")
$link = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $desktop "Nibras.lnk"))
$link.TargetPath = Join-Path $root "Nibras.bat"
$link.WorkingDirectory = $root
$link.IconLocation = (Join-Path $root "assets\icon.ico") + ",0"
$link.WindowStyle = 7
$link.Save()
Write-Host "Done. Nibras is on your desktop."
