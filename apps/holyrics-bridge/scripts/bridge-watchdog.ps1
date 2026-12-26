$ErrorActionPreference = "Continue"
$BridgeDir = Split-Path -Parent $PSScriptRoot
$IndexJs = Join-Path $BridgeDir "dist\index.js"
$LogDir = Join-Path $BridgeDir "logs"
$OutLog = Join-Path $LogDir "bridge.log"
$ErrLog = Join-Path $LogDir "bridge-error.log"

if (-not (Test-Path $LogDir)) {
  New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
}

function Rotate-LogIfNeeded([string]$LogPath) {
  if ((Test-Path $LogPath) -and ((Get-Item $LogPath).Length -gt 1048576)) {
    Move-Item -Path $LogPath -Destination "$LogPath.old" -Force -ErrorAction SilentlyContinue
  }
}

while ($true) {
  Rotate-LogIfNeeded $OutLog
  Rotate-LogIfNeeded $ErrLog

  $startedAt = Get-Date
  try {
    $proc = Start-Process -FilePath "node.exe" `
      -ArgumentList @("--env-file-if-exists=.env", $IndexJs) `
      -WorkingDirectory $BridgeDir `
      -WindowStyle Hidden `
      -RedirectStandardOutput $OutLog `
      -RedirectStandardError $ErrLog `
      -PassThru
    $proc.WaitForExit()
  } catch {
    $stamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    Add-Content -Path $ErrLog -Value "[$stamp] Watchdog failed to start node.exe: $($_.Exception.Message)"
  }

  $uptimeSeconds = ((Get-Date) - $startedAt).TotalSeconds
  if ($uptimeSeconds -lt 5) {
    Start-Sleep -Seconds 10
  } else {
    Start-Sleep -Seconds 5
  }
}
