param([switch]$Notify)

$ErrorActionPreference = "Stop"
$BridgeDir = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $BridgeDir ".env"
$IndexJs = Join-Path $BridgeDir "dist\index.js"
$StopScript = Join-Path $PSScriptRoot "stop-bridge.ps1"
$WatchdogScript = Join-Path $PSScriptRoot "bridge-watchdog.ps1"

function Show-Popup([string]$Message, [int]$Icon) {
  $shell = New-Object -ComObject WScript.Shell
  [void]$shell.Popup($Message, 6, "Comuniva - Ponte Holyrics", $Icon)
}

if (-not (Test-Path $EnvFile)) {
  if ($Notify) {
    Show-Popup "Arquivo .env nao encontrado em $BridgeDir.`nCopie .env.example para .env e preencha os tokens." 16
  }
  exit 1
}

if (-not (Test-Path $IndexJs)) {
  if ($Notify) {
    Show-Popup "Arquivo dist\index.js nao encontrado em $BridgeDir." 16
  }
  exit 1
}

# Ensure single instance by stopping any previous watchdog/node processes.
& $StopScript | Out-Null
Start-Sleep -Milliseconds 300

Start-Process -FilePath "powershell.exe" `
  -ArgumentList @("-NoProfile", "-WindowStyle", "Hidden", "-ExecutionPolicy", "Bypass", "-File", $WatchdogScript) `
  -WorkingDirectory $BridgeDir `
  -WindowStyle Hidden

Start-Sleep -Seconds 2

$alive = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object {
  $_.CommandLine -like "*$IndexJs*" -or
  ($_.CommandLine -like "*holyrics-bridge*" -and $_.CommandLine -like "*dist\index.js*")
}

if ($Notify) {
  if ($alive) {
    Show-Popup "Ponte Comuniva -> Holyrics ativa em segundo plano!`n`nNenhuma janela ficara aberta. Para verificar o status, abra /kids/alerts no Comuniva." 64
  } else {
    Show-Popup "Nao foi possivel iniciar a ponte. Verifique o arquivo .env e logs\bridge-error.log." 16
    exit 1
  }
}
