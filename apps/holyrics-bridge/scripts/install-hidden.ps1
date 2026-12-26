$ErrorActionPreference = "Stop"
$BridgeDir = Split-Path -Parent $PSScriptRoot
$StartHidden = Join-Path $PSScriptRoot "start-bridge-hidden.ps1"
$StartupDir = [Environment]::GetFolderPath("Startup")
$DesktopDir = [Environment]::GetFolderPath("Desktop")

$shell = New-Object -ComObject WScript.Shell

# 1. Silent logon autostart shortcut (no popup on boot).
$startupLink = $shell.CreateShortcut((Join-Path $StartupDir "Comuniva - Ponte Holyrics.lnk"))
$startupLink.TargetPath = "powershell.exe"
$startupLink.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$StartHidden`""
$startupLink.WorkingDirectory = $BridgeDir
$startupLink.WindowStyle = 7
$startupLink.IconLocation = "shell32.dll,14"
$startupLink.Description = "Inicia a Ponte Comuniva -> Holyrics em segundo plano ao ligar o Windows"
$startupLink.Save()

# 2. Easy-access Desktop shortcut (restarts safely in background + confirmation popup).
$desktopLink = $shell.CreateShortcut((Join-Path $DesktopDir "Comuniva - Ponte Holyrics.lnk"))
$desktopLink.TargetPath = "powershell.exe"
$desktopLink.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$StartHidden`" -Notify"
$desktopLink.WorkingDirectory = $BridgeDir
$desktopLink.WindowStyle = 7
$desktopLink.IconLocation = "shell32.dll,14"
$desktopLink.Description = "Inicia ou reinicia a Ponte Comuniva -> Holyrics em segundo plano"
$desktopLink.Save()

# Start immediately in hidden mode with confirmation popup.
& $StartHidden -Notify
