<#
  Starts the local MySQL 8 server used for development.

  Defaults match the local setup at C:\Users\dhine\mysql. Override with:
    $env:MYSQL_HOME  - folder containing my.ini and the MySQL distribution
    $env:MYSQL_INI   - full path to my.ini
    $env:MYSQLD_EXE  - full path to mysqld.exe

  Usage:  .\scripts\db-start.ps1
#>
$ErrorActionPreference = 'Stop'

$mysqlHome = if ($env:MYSQL_HOME) { $env:MYSQL_HOME } else { 'C:\Users\dhine\mysql' }
$ini = if ($env:MYSQL_INI) { $env:MYSQL_INI } else { Join-Path $mysqlHome 'my.ini' }

if ($env:MYSQLD_EXE) {
  $mysqld = $env:MYSQLD_EXE
} else {
  $found = Get-ChildItem -Path $mysqlHome -Recurse -Filter 'mysqld.exe' -ErrorAction SilentlyContinue |
    Select-Object -First 1
  $mysqld = if ($found) { $found.FullName } else { Join-Path $mysqlHome 'bin\mysqld.exe' }
}

if (-not (Test-Path -LiteralPath $mysqld)) {
  Write-Error "mysqld.exe not found at '$mysqld'. Set MYSQLD_EXE or MYSQL_HOME."
}
if (-not (Test-Path -LiteralPath $ini)) {
  Write-Error "my.ini not found at '$ini'. Set MYSQL_INI or MYSQL_HOME."
}

$listening = Get-NetTCPConnection -State Listen -LocalPort 3306 -ErrorAction SilentlyContinue
if ($listening) {
  Write-Host 'MySQL is already running on port 3306.'
  exit 0
}

Start-Process -FilePath $mysqld -ArgumentList ('--defaults-file="' + $ini + '"') -WindowStyle Hidden

for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Milliseconds 500
  if (Get-NetTCPConnection -State Listen -LocalPort 3306 -ErrorAction SilentlyContinue) {
    Write-Host 'MySQL started on 127.0.0.1:3306.'
    exit 0
  }
}

Write-Error 'MySQL did not start within 15 seconds. Check the MySQL error log.'
