# HubAIO Multilogin runner: installs the runner, runs its setup, and starts it whenever you sign in to Windows.
# Works from the hub install folder (your VPS) or downloaded from the hub (anyone else's PC).
$ErrorActionPreference = 'Stop'
$Here = if ($PSScriptRoot) { $PSScriptRoot } else { $env:TEMP }
function Say($m, $c = 'Cyan') { Write-Host $m -ForegroundColor $c }
function Fail($m) { Say "`n$m" 'Red'; exit 1 }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Say "`n=== HubAIO Multilogin runner ===`n" 'Yellow'

$Dest = if (Test-Path 'C:\AmazonHub\server.js') { 'C:\AmazonHub\runner' } else { Join-Path $env:LOCALAPPDATA 'HubAIO-Runner' }

# Node.js 18+ (the runner needs nothing else)
function NodeOk { try { $v = (& node -v) -replace 'v', ''; return [int]$v.Split('.')[0] -ge 18 } catch { return $false } }
if (-not (NodeOk)) {
  Say 'Installing Node.js (needed to run the runner)...'
  try { winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements --silent | Out-Null } catch {}
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}
$node = if (NodeOk) { (Get-Command node).Source } else { $null }
if (-not $node) { # no winget: download a private copy of Node.js next to the runner (no administrator needed)
  try {
    Say 'Downloading Node.js...'
    $idx = Invoke-RestMethod 'https://nodejs.org/dist/index.json'
    $rel = $idx | Where-Object { $_.lts } | Select-Object -First 1
    $zip = Join-Path $env:TEMP "node-$($rel.version)-win-x64.zip"
    Invoke-WebRequest "https://nodejs.org/dist/$($rel.version)/node-$($rel.version)-win-x64.zip" -OutFile $zip -UseBasicParsing
    $nd = Join-Path $Dest 'node'; New-Item -ItemType Directory -Force -Path $nd | Out-Null
    Expand-Archive $zip -DestinationPath $nd -Force
    $node = (Get-ChildItem $nd -Recurse -Filter node.exe | Select-Object -First 1).FullName
  } catch {}
  if (-not $node) { Fail 'Node.js could not be installed. Install the LTS version from nodejs.org, then run this again.' }
}

# stop an older copy
if (Get-ScheduledTask -TaskName 'AmazonHub-Runner' -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName 'AmazonHub-Runner' -ErrorAction SilentlyContinue }
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*runner.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

New-Item -ItemType Directory -Force -Path $Dest | Out-Null
$local = Join-Path $Here 'runner\runner.js'
if (Test-Path $local) { Copy-Item $local $Dest -Force }
elseif ($env:HUB_URL) { Invoke-WebRequest "$($env:HUB_URL)/runner/runner.js" -OutFile "$Dest\runner.js" -UseBasicParsing }
else { Fail 'Could not find runner\runner.js. Unzip the whole HubAIO-runner.zip (hub: Settings > Multilogin runner) and run Install runner.bat from that folder.' }

Say 'Make sure the Multilogin app is open and signed in before you continue.' 'Yellow'
& $node "$Dest\runner.js" setup
if ($LASTEXITCODE -ne 0) { Fail 'Setup did not finish. Fix the message above and run Install runner.bat again.' }

# runs with no window at all: Windows' own console host in headless mode (Windows 10 1809+ / Windows 11); older Windows shows a minimised-able window
$conhost = Join-Path $env:WINDIR 'System32\conhost.exe'
if ((Test-Path $conhost) -and [Environment]::OSVersion.Version.Build -ge 17763) { $action = New-ScheduledTaskAction -Execute $conhost -Argument "--headless `"$node`" `"$Dest\runner.js`"" -WorkingDirectory $Dest }
else { $action = New-ScheduledTaskAction -Execute $node -Argument "`"$Dest\runner.js`"" -WorkingDirectory $Dest }
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName 'AmazonHub-Runner' -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
Start-ScheduledTask -TaskName 'AmazonHub-Runner'
Say "`nRunner installed and running in the background (no window). It starts by itself whenever you sign in to Windows." 'Green'
Say "Now link your Multilogin profiles to their accounts in the hub: menu > Multilogin runner." 'Green'
Say "Then you can test one: $node `"$Dest\runner.js`" test" 'Gray'
Say "Log: $Dest\runner.log" 'Gray'
Say "On a VPS: when you leave Remote Desktop, close the window - don't Sign out, or Multilogin and the runner stop." 'Yellow'
