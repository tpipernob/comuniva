$ErrorActionPreference = "SilentlyContinue"
$BridgeDir = Split-Path -Parent $PSScriptRoot
$IndexJs = Join-Path $BridgeDir "dist\index.js"
$StoppedAny = $false

# Stop watchdog processes first so they do not respawn node.exe.
$watchdogs = Get-CimInstance Win32_Process | Where-Object {
  ($_.Name -eq "powershell.exe" -or $_.Name -eq "pwsh.exe") -and
  $_.ProcessId -ne $PID -and
  $_.CommandLine -like "*bridge-watchdog.ps1*"
}
foreach ($proc in $watchdogs) {
  Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
  $StoppedAny = $true
}

# Stop node.exe instances running this bridge.
$nodes = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object {
  $_.CommandLine -like "*$IndexJs*" -or
  ($_.CommandLine -like "*holyrics-bridge*" -and $_.CommandLine -like "*dist\index.js*")
}
foreach ($proc in $nodes) {
  Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
  $StoppedAny = $true
}

if ($StoppedAny) {
  Write-Host "Ponte encerrada."
} else {
  Write-Host "Nenhuma instancia em execucao encontrada."
}
