<#
  Stops the local MySQL server listening on port 3306.

  The app database user has no SHUTDOWN privilege, so this stops the mysqld
  process directly. InnoDB performs normal crash recovery on the next start.

  Usage:  .\scripts\db-stop.ps1
#>
$ErrorActionPreference = 'Stop'

$conn = Get-NetTCPConnection -State Listen -LocalPort 3306 -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $conn) {
  Write-Host 'MySQL is not running.'
  exit 0
}

$proc = Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue
if (-not $proc -or $proc.ProcessName -ne 'mysqld') {
  $name = if ($proc) { $proc.ProcessName } else { 'unknown' }
  Write-Error "Port 3306 is held by '$name' (PID $($conn.OwningProcess)), not mysqld. Refusing to stop it."
}

Stop-Process -Id $proc.Id -Force
Start-Sleep -Milliseconds 800
Write-Host "MySQL stopped (PID $($proc.Id))."
