# One-time set-up of the HubAIO auto-updater on this computer (run from "Set up auto-update.bat" in the same folder).
# It copies update-hubaio.ps1 from this folder (nothing is downloaded and run) and adds the scheduled task "HubAIO auto-update".
param([Parameter(Mandatory=$true)][string]$Hub, [Parameter(Mandatory=$true)][string]$Key)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$dir = Join-Path $env:LOCALAPPDATA 'HubAIO-updater'; New-Item -ItemType Directory -Force $dir | Out-Null
$script = Join-Path $dir 'update.ps1'
$here = if ($PSScriptRoot) { $PSScriptRoot } else { Split-Path -Parent $MyInvocation.MyCommand.Path }
$src = Join-Path $here 'update-hubaio.ps1'; if (-not (Test-Path $src)) { throw 'update-hubaio.ps1 is missing: unzip the whole HubAIO-auto-update.zip into one folder and run the .bat from there' }
Copy-Item $src $script -Force
$arg = '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $script + '" -Hub "' + $Hub + '" -Key "' + $Key + '"'
$conhost = Join-Path $env:WINDIR 'System32\conhost.exe' # no window, not even a flash: Windows' own console host in headless mode (Windows 10 1809+ / 11)
if ((Test-Path $conhost) -and [Environment]::OSVersion.Version.Build -ge 17763) { $action = New-ScheduledTaskAction -Execute $conhost -Argument ('--headless powershell.exe ' + $arg) }
else { $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $arg }
$atLogon = New-ScheduledTaskTrigger -AtLogOn -User ($env:USERDOMAIN + '\' + $env:USERNAME)
$every3h = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Hours 3)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
$who = New-ScheduledTaskPrincipal -UserId ($env:USERDOMAIN + '\' + $env:USERNAME) -LogonType Interactive
Register-ScheduledTask -TaskName 'HubAIO auto-update' -Action $action -Trigger $atLogon, $every3h -Settings $settings -Principal $who -Force | Out-Null
Write-Host 'Checking for a HubAIO update now...' -ForegroundColor Cyan
& $script -Hub $Hub -Key $Key
Write-Host ''
Write-Host 'Done. HubAIO now updates itself on this computer: when you sign in and every 3 hours.' -ForegroundColor Green
Write-Host 'Open profiles pick up a new version by themselves within a few minutes (Multilogin profiles on their next start).'
