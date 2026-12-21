# Self-update, started by the hub when you install an update from the hub (System status > Update the hub).
# 1. Unzips the update and checks it is a real hub update (server.js and app.js present, version found).
# 2. Copies it over this folder (your data folder is never in the zip, so nothing of yours is touched).
# 3. Updates every HubAIO folder on this server's desktops (Desktop\extension\hub-sync), same as the PowerShell line did.
# 4. Books a one-off Windows task that starts the hub again 20 seconds later, then the hub stops itself.
param([Parameter(Mandatory=$true)][string]$Zip, [Parameter(Mandatory=$true)][string]$Dest)
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
try {
  $t = Join-Path $env:TEMP ('ahub-update-' + [guid]::NewGuid().ToString('N'))
  Expand-Archive $Zip $t -Force
  $src = Join-Path $t 'amazon-hub'
  if (-not (Test-Path (Join-Path $src 'server.js')) -or -not (Test-Path (Join-Path $src 'public\app.js'))) { throw 'That zip is not a hub update (no amazon-hub\server.js inside)' }
  $m = Select-String -Path (Join-Path $src 'public\app.js') -Pattern "HUB_VERSION = '([^']+)'" | Select-Object -First 1
  if (-not $m) { throw 'No hub version found in the update' }
  $ver = $m.Matches[0].Groups[1].Value
  if (Test-Path (Join-Path $src 'data')) { Remove-Item (Join-Path $src 'data') -Recurse -Force } # never overwrite your data
  Copy-Item (Join-Path $src '*') $Dest -Recurse -Force
  $ext = 0; $hz = Join-Path $Dest 'public\downloads\HubAIO.zip'
  if (Test-Path $hz) {
    foreach ($u in Get-ChildItem 'C:\Users' -Directory -ErrorAction SilentlyContinue) {
      $d = Join-Path $u.FullName 'Desktop\extension\hub-sync'
      if (Test-Path (Join-Path $d 'manifest.json')) { Get-ChildItem $d -Force | Remove-Item -Recurse -Force; Expand-Archive $hz $d -Force; $ext++ }
    }
  }
  $a = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument '-NoProfile -WindowStyle Hidden -Command "Start-ScheduledTask -TaskName AmazonHub-App"'
  $tr = New-ScheduledTaskTrigger -Once -At (Get-Date).AddSeconds(20)
  Register-ScheduledTask -TaskName 'AmazonHub-Restart' -Action $a -Trigger $tr -User 'SYSTEM' -RunLevel Highest -Force | Out-Null
  Remove-Item $t -Recurse -Force -ErrorAction SilentlyContinue
  Write-Output ('OK ' + $ver + ' ' + $ext)
} catch { Write-Output ('FAIL ' + $_.Exception.Message); exit 1 }
