# Puts a Habka shortcut, with its icon, on the desktop.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$desktop = [Environment]::GetFolderPath("Desktop")
$link = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $desktop "Habka.lnk"))
$link.TargetPath = Join-Path $root "Nibras.bat"
$link.WorkingDirectory = $root
$link.IconLocation = (Join-Path $root "assets\icon.ico") + ",0"
$link.WindowStyle = 7
$link.Save()
Write-Host "Done. Habka is on your desktop."
