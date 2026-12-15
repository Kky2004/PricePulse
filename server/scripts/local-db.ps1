# Starts, stops or checks the LOCAL development database (never Supabase).
#
#   npm run db:start     npm run db:stop     npm run db:status
#
# The data lives in $HOME\.pricepulse\pgdata (port 55432, trust auth, localhost only),
# outside the repo and outside temp folders. If it doesn't exist yet, db:start creates
# an empty server; then create the schema as in server/README.md and run `npm run seed:dev`.
# Override with $env:PRICEPULSE_PGDATA, $env:PRICEPULSE_PGBIN or $env:PRICEPULSE_PGPORT.
param([ValidateSet('start', 'stop', 'status')][string]$Action = 'status')
# Continue, not Stop: Windows PowerShell 5.1 turns a native tool's stderr into errors.
$ErrorActionPreference = 'Continue'

$data = if ($env:PRICEPULSE_PGDATA) { $env:PRICEPULSE_PGDATA } else { Join-Path $HOME '.pricepulse\pgdata' }
$bin = if ($env:PRICEPULSE_PGBIN) { $env:PRICEPULSE_PGBIN } else {
  (Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\pg_ctl.exe' -ErrorAction SilentlyContinue |
    Sort-Object { [int]$_.Directory.Parent.Name } -Descending | Select-Object -First 1).DirectoryName
}
$port = if ($env:PRICEPULSE_PGPORT) { $env:PRICEPULSE_PGPORT } else { '55432' }
if (-not $bin) { throw 'PostgreSQL not found. Install it, or set $env:PRICEPULSE_PGBIN to its bin folder.' }
$pgctl = Join-Path $bin 'pg_ctl.exe'
$log = Join-Path (Split-Path $data) 'postgres.log'

switch ($Action) {
  'start' {
    if (-not (Test-Path (Join-Path $data 'PG_VERSION'))) {
      Write-Host "Creating a new local database in $data"
      New-Item -ItemType Directory -Force (Split-Path $data) | Out-Null
      & (Join-Path $bin 'initdb.exe') -D $data -U postgres -A trust -E UTF8 --no-instructions
      if ($LASTEXITCODE) { exit $LASTEXITCODE }
      $created = $true
    }
    & $pgctl -D $data status *> $null
    if ($LASTEXITCODE -eq 0) { Write-Host "Local database already running on port $port."; exit 0 }
    & $pgctl -D $data -o "-p $port -c listen_addresses=localhost -c TimeZone=UTC" -l $log -w start
    if ($LASTEXITCODE) { Write-Host "Could not start it. See $log"; exit $LASTEXITCODE }
    if ($created) { Write-Host 'New, empty server. Create pricepulse_dev and its schema as in server/README.md, then npm run seed:dev.' }
    Write-Host "Local database running on localhost:$port (log: $log)"
  }
  'stop' { & $pgctl -D $data -m fast stop }
  'status' { & $pgctl -D $data status }
}
