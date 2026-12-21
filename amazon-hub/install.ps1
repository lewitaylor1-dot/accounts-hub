# Amazon Accounts Hub - one-click installer / updater for a Windows VPS.
# Installs Node.js (if needed) and Caddy (automatic HTTPS), copies the app to C:\AmazonHub,
# opens ports 80/443, creates the first admin and registers both as start-up tasks.
# Re-running it updates the app and keeps all data.
$ErrorActionPreference = 'Stop'
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$Dest = 'C:\AmazonHub'

function Say($m, $c = 'Cyan') { Write-Host $m -ForegroundColor $c }
function WriteFile($path, $text) { [IO.File]::WriteAllText($path, $text, (New-Object Text.UTF8Encoding($false))) }
function Fail($m) { Write-Host "`n$m" -ForegroundColor Red; Read-Host 'Press Enter to close'; exit 1 }

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { Fail 'Run install.bat as Administrator (right-click > Run as administrator).' }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

Say "`n=== Amazon Accounts Hub installer ===`n" 'Yellow'
$updating = Test-Path (Join-Path $Dest 'data\hub.db')
if ((Test-Path (Join-Path $Dest 'data')) -and -not $updating) { Say 'Previous install was incomplete. Finishing it now.' 'Yellow' }
if ($updating) { Say 'Existing install found. Updating the app; your data and logins are kept.' 'Green' }

# ---- settings ----
$cfgPath = Join-Path $Dest 'install-settings.json'
$prev = if (Test-Path $cfgPath) { Get-Content $cfgPath -Raw | ConvertFrom-Json } else { [pscustomobject]@{ domain = 'hub.taylorcrest.co.uk' } }
$domain = Read-Host ("Web address for the hub, e.g. hub.yourdomain.co.uk" + $(if ($prev) { " [$($prev.domain)]" } else { '' }))
if (-not $domain -and $prev) { $domain = $prev.domain }
$domain = $domain.Trim().ToLower() -replace '^https?://', '' -replace '/.*$', ''
if ($domain -notmatch '^[a-z0-9.-]+\.[a-z]{2,}$') { Fail "That doesn't look like a web address: $domain" }

# ---- Node.js 22.13+ (has built-in SQLite) ----
function NodeOk { try { $v = (& node -v) -replace 'v', ''; $p = $v.Split('.'); return ([int]$p[0] -gt 22) -or ([int]$p[0] -eq 22 -and [int]$p[1] -ge 13) } catch { return $false } }
if (-not (NodeOk)) {
  Say 'Installing Node.js LTS...'
  $idx = Invoke-RestMethod 'https://nodejs.org/dist/index.json'
  $rel = $idx | Where-Object { $_.lts -and ([int]($_.version.TrimStart('v').Split('.')[0]) -ge 22) } | Select-Object -First 1
  $msi = Join-Path $env:TEMP "node-$($rel.version)-x64.msi"
  Invoke-WebRequest "https://nodejs.org/dist/$($rel.version)/node-$($rel.version)-x64.msi" -OutFile $msi -UseBasicParsing
  Start-Process msiexec.exe -ArgumentList "/i `"$msi`" /qn" -Wait
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not (NodeOk)) { Fail 'Node.js did not install. Install Node.js 22 LTS or newer from nodejs.org, then run this again.' }
}
$node = (Get-Command node).Source
Say "Node.js $(& node -v) at $node" 'Green'

# ---- stop running copies before updating ----
foreach ($t in 'AmazonHub-App', 'AmazonHub-Caddy') { if (Get-ScheduledTask -TaskName $t -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName $t -ErrorAction SilentlyContinue } }
if (Get-Service 'AmazonHubCaddy' -ErrorAction SilentlyContinue) { Stop-Service 'AmazonHubCaddy' -Force -ErrorAction SilentlyContinue }
Get-Process caddy -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$Dest*" } | Stop-Process -Force
# Stopping the task can leave node.exe running and holding the port, which stops the new version starting
Get-NetTCPConnection -LocalPort 3080 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
Start-Sleep 2
if (Get-NetTCPConnection -LocalPort 3080 -State Listen -ErrorAction SilentlyContinue) { Fail 'Something is still using port 3080 and could not be stopped. Restart the VPS, then run install.bat again.' }

# ---- copy the app (never touches data\ or config.json) ----
New-Item -ItemType Directory -Force -Path $Dest, "$Dest\public", "$Dest\data", "$Dest\caddy", "$Dest\logs" | Out-Null
Get-ChildItem -Path $Here -Filter '*.js' -File | ForEach-Object { Copy-Item $_.FullName $Dest -Force } # every app file, so a new one is never missed
foreach ($f in 'update-hubaio.ps1', 'updater-setup.ps1', 'fix-caddy.ps1') { if (Test-Path (Join-Path $Here $f)) { Copy-Item (Join-Path $Here $f) $Dest -Force } } # served to your computers by the hub
New-Item -ItemType Directory -Force -Path "$Dest\lib" | Out-Null
Copy-Item (Join-Path $Here 'lib\*') "$Dest\lib" -Force
Copy-Item (Join-Path $Here 'public\*') "$Dest\public" -Recurse -Force
Copy-Item (Join-Path $Here 'README.md') $Dest -Force -ErrorAction SilentlyContinue
if (Test-Path "$Dest\runner\runner.json") { # keep the Multilogin runner on this VPS up to date too
  Copy-Item (Join-Path $Here 'runner\runner.js') "$Dest\runner" -Force -ErrorAction SilentlyContinue
  if (Get-ScheduledTask -TaskName 'AmazonHub-Runner' -ErrorAction SilentlyContinue) { Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*runner.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; Start-ScheduledTask -TaskName 'AmazonHub-Runner' -ErrorAction SilentlyContinue }
}
$srcHash = (Get-FileHash (Join-Path $Here 'public\app.js')).Hash; $dstHash = (Get-FileHash "$Dest\public\app.js").Hash
if ($srcHash -ne $dstHash) { Fail "The new hub files didn't copy into $Dest\public. Close anything using that folder and run install.bat again." }
$ver = (Select-String -Path "$Dest\public\app.js" -Pattern "HUB_VERSION = '([^']+)'").Matches[0].Groups[1].Value
Say "Hub files updated to v$ver" 'Green'
WriteFile "$Dest\config.json" (@{ port = 3080; host = '127.0.0.1'; secureCookies = $true; backupsKeep = 14 } | ConvertTo-Json)
WriteFile $cfgPath (@{ domain = $domain } | ConvertTo-Json)

# ---- Caddy (HTTPS certificates are fetched and renewed automatically) ----
$caddy = "$Dest\caddy\caddy.exe"
if (-not (Test-Path $caddy)) {
  Say 'Downloading Caddy (handles HTTPS)...'
  Invoke-WebRequest 'https://caddyserver.com/api/download?os=windows&arch=amd64' -OutFile $caddy -UseBasicParsing
}
@"
{
	storage file_system {
		root $($Dest -replace '\\','/')/caddy/data/caddy
	}
	log {
		output file $($Dest -replace '\\','/')/logs/caddy-server.log {
			roll_size 10MiB
			roll_keep 5
		}
	}
}
$domain {
	encode gzip
	reverse_proxy 127.0.0.1:3080
	log {
		output file $($Dest -replace '\\','/')/logs/access.log {
			roll_size 10MiB
			roll_keep 5
		}
	}
}
"@ | Set-Content "$Dest\caddy\Caddyfile" -Encoding ASCII
@"
@echo off
set XDG_DATA_HOME=$Dest\caddy\data
set XDG_CONFIG_HOME=$Dest\caddy\config
"$caddy" run --config "$Dest\caddy\Caddyfile" --adapter caddyfile >> "$Dest\logs\caddy.log" 2>&1
"@ | Set-Content "$Dest\caddy\run-caddy.cmd" -Encoding ASCII
@"
@echo off
cd /d "$Dest"
"$node" server.js >> "$Dest\logs\app.log" 2>&1
"@ | Set-Content "$Dest\run-app.cmd" -Encoding ASCII

# ---- firewall ----
foreach ($p in 80, 443) {
  if (-not (Get-NetFirewallRule -DisplayName "AmazonHub $p" -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName "AmazonHub $p" -Direction Inbound -Protocol TCP -LocalPort $p -Action Allow | Out-Null
  }
}
$busy = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -in 80, 443 }
if ($busy) {
  $who = ($busy | ForEach-Object { (Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).ProcessName } | Select-Object -Unique) -join ', '
  Say "Warning: ports 80/443 are already used by: $who. Caddy needs them for HTTPS. If that is IIS, stop it (or its Default Web Site) and run this again." 'Yellow'
}

# ---- first admin ----
$hasAdmin = $false
if ($updating) { $hasAdmin = $true }
if (-not $hasAdmin) {
  Say "`nCreate your admin login (you can invite friends from inside the hub)." 'Yellow'
  do { $u = Read-Host 'Admin username (3-32 letters/numbers)' } until ($u -match '^[A-Za-z0-9._-]{3,32}$')
  do {
    $p1 = Read-Host 'Admin password (10+ characters)' -AsSecureString
    $p2 = Read-Host 'Type it again' -AsSecureString
    $a = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($p1))
    $b = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($p2))
    if ($a -ne $b) { Say 'Passwords did not match.' 'Red' } elseif ($a.Length -lt 10) { Say 'Use at least 10 characters.' 'Red' }
  } until ($a -eq $b -and $a.Length -ge 10)
  $env:HUB_PASSWORD = $a
  Push-Location $Dest; & $node server.js --create-admin $u; $code = $LASTEXITCODE; Pop-Location
  if ($code -ne 0) { Remove-Item Env:HUB_PASSWORD -ErrorAction SilentlyContinue; Fail 'Could not create the admin login (see the message above). Nothing else was changed; run install.bat again after fixing it.' }
  Remove-Item Env:HUB_PASSWORD; $a = $null; $b = $null
}

# ---- start-up tasks (run as SYSTEM, restart if they stop) ----
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$trigger = New-ScheduledTaskTrigger -AtStartup
Register-ScheduledTask -TaskName 'AmazonHub-App' -Action (New-ScheduledTaskAction -Execute "$Dest\run-app.cmd" -WorkingDirectory $Dest) -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
if (Get-Service 'AmazonHubCaddy' -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName 'AmazonHub-Caddy' -Confirm:$false -ErrorAction SilentlyContinue } # Caddy runs as a Windows service (set up by fix-caddy.ps1)
else { Register-ScheduledTask -TaskName 'AmazonHub-Caddy' -Action (New-ScheduledTaskAction -Execute $caddy -Argument "run --config `"$Dest\caddy\Caddyfile`" --adapter caddyfile" -WorkingDirectory "$Dest\caddy") -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null }
Start-ScheduledTask -TaskName 'AmazonHub-App'; if (Get-Service 'AmazonHubCaddy' -ErrorAction SilentlyContinue) { Restart-Service 'AmazonHubCaddy' -Force } else { Start-ScheduledTask -TaskName 'AmazonHub-Caddy' }
# Caddy can occasionally start but get stuck without opening port 443: if so, fix-caddy.ps1 restarts it (trying SYSTEM, then this user)
for ($i = 0; $i -lt 20 -and -not (Get-NetTCPConnection -LocalPort 443 -State Listen -ErrorAction SilentlyContinue); $i++) { Start-Sleep 1 }
if (-not (Get-NetTCPConnection -LocalPort 443 -State Listen -ErrorAction SilentlyContinue)) { Say 'HTTPS (Caddy) is slow to start: restarting it...' 'Yellow'; & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Here 'fix-caddy.ps1') }

# ---- check (wait up to 30 seconds for the hub to answer) ----
$appOk = $false
for ($i = 0; $i -lt 15 -and -not $appOk; $i++) {
  Start-Sleep 2
  try { $r = Invoke-WebRequest 'http://127.0.0.1:3080/' -UseBasicParsing -TimeoutSec 5; $appOk = $r.StatusCode -eq 200 } catch { $appOk = $false }
}
$ip = try { (Invoke-RestMethod 'https://api.ipify.org' -TimeoutSec 10) } catch { 'this server''s public IP' }
$dns = try { (Resolve-DnsName $domain -Type A -ErrorAction Stop | Where-Object { $_.IPAddress } | Select-Object -First 1).IPAddress } catch { $null }

Say "`n=== Done ===" 'Yellow'
if ($appOk) { Say 'The hub is running on this server.' 'Green' }
else {
  Say "The hub didn't start. Last lines of $Dest\logs\app.log:" 'Red'
  if (Test-Path "$Dest\logs\app.log") { Get-Content "$Dest\logs\app.log" -Tail 12 | ForEach-Object { Write-Host "   $_" } }
}
if ($dns -eq $ip) { Say "DNS for $domain already points here ($ip). HTTPS should be live within a minute." 'Green' }
else {
  Say "`nOne step left: add a DNS record at your domain provider" 'Yellow'
  Say "   Type: A    Name: $($domain.Split('.')[0])    Value: $ip"
  Say "Once it's in place (can take a few minutes), HTTPS is set up automatically."
}
Say "Also make sure your VPS provider's firewall allows ports 80 and 443."
Say "`nOpen: https://$domain" 'Green'
Read-Host "`nPress Enter to close"
