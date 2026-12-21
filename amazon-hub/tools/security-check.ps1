# Accounts Hub - server security check (REPORT ONLY: changes nothing)
# Run in PowerShell on the VPS:  powershell -ExecutionPolicy Bypass -File C:\AmazonHub\tools\security-check.ps1
# Some checks need an elevated (Run as administrator) window; they say so if they can't read.

$ErrorActionPreference = 'SilentlyContinue'
$results = New-Object System.Collections.ArrayList
function Add-Result($area, $status, $detail, $fix) {
  [void]$results.Add([pscustomobject]@{ Area = $area; Status = $status; Detail = $detail; Fix = $fix })
}
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

# 1. Remote Desktop
$rdpOff = (Get-ItemProperty 'HKLM:\System\CurrentControlSet\Control\Terminal Server').fDenyTSConnections
if ($rdpOff -eq 1) { Add-Result 'Remote Desktop' 'OK' 'RDP is turned off' '' }
else {
  $rules = Get-NetFirewallRule -Enabled True -Direction Inbound -Action Allow | Where-Object { ($_ | Get-NetFirewallPortFilter).LocalPort -contains '3389' }
  $open = @(); foreach ($r in $rules) { $a = ($r | Get-NetFirewallAddressFilter).RemoteAddress; if ($a -contains 'Any') { $open += $r.DisplayName } }
  if ($open.Count) { Add-Result 'Remote Desktop' 'RISK' ("RDP (3389) is open to the whole internet: " + ($open -join ', ')) 'Limit the rule to your own IP (rule > Scope > Remote IP), or use your VPS provider''s firewall / a VPN' }
  elseif ($rules) { Add-Result 'Remote Desktop' 'OK' 'RDP is on but limited to specific addresses' '' }
  else { Add-Result 'Remote Desktop' 'CHECK' 'RDP is on; no matching Windows firewall rule found (your VPS provider''s firewall may handle it)' 'Make sure only your IP can reach port 3389' }
  $nla = (Get-ItemProperty 'HKLM:\System\CurrentControlSet\Control\Terminal Server\WinStations\RDP-Tcp').UserAuthentication
  if ($nla -eq 1) { Add-Result 'RDP sign-in (NLA)' 'OK' 'Network Level Authentication is required' '' } else { Add-Result 'RDP sign-in (NLA)' 'RISK' 'NLA is off' 'System Properties > Remote > tick "Allow connections only from computers running Remote Desktop with Network Level Authentication"' }
}

# 2. Account lockout
$na = net accounts 2>$null
$line = $na | Select-String 'Lockout threshold'
$thr = if ($line) { ($line.ToString() -replace '.*:\s*', '').Trim() } else { '' }
if (!$thr) { Add-Result 'Account lockout' 'CHECK' 'Could not read the lockout policy' 'Run this window as administrator' }
elseif ($thr -match 'Never' -or $thr -eq '0') { Add-Result 'Account lockout' 'RISK' 'No lockout: password guessing over RDP is unlimited' 'Run as admin: net accounts /lockoutthreshold:10 /lockoutwindow:15 /lockoutduration:15' }
else { Add-Result 'Account lockout' 'OK' ("Locks after $thr wrong passwords") '' }

# 3. Windows updates
$last = Get-HotFix | Where-Object { $_.InstalledOn } | Sort-Object InstalledOn -Descending | Select-Object -First 1
if ($last) { $days = [int]((Get-Date) - $last.InstalledOn).TotalDays
  if ($days -gt 35) { Add-Result 'Windows updates' 'RISK' ("Last update installed $days days ago ($($last.HotFixID))") 'Settings > Windows Update > Check for updates, then restart' }
  else { Add-Result 'Windows updates' 'OK' ("Last update $days days ago ($($last.HotFixID))") '' } }
else { Add-Result 'Windows updates' 'CHECK' 'Could not read installed updates' 'Check Windows Update manually' }
if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired') { Add-Result 'Pending restart' 'CHECK' 'Updates are waiting for a restart' 'Restart the server at a quiet time' }

# 4. Firewall and antivirus
foreach ($p in Get-NetFirewallProfile) { if ($p.Enabled) { Add-Result ("Firewall: " + $p.Name) 'OK' 'On' '' } else { Add-Result ("Firewall: " + $p.Name) 'RISK' 'Off' 'Turn the Windows firewall on for this profile' } }
$mp = Get-MpComputerStatus
if ($mp) { if ($mp.RealTimeProtectionEnabled) { Add-Result 'Microsoft Defender' 'OK' ("Real-time protection on, signatures " + [int]((Get-Date) - $mp.AntivirusSignatureLastUpdated).TotalDays + " days old") '' } else { Add-Result 'Microsoft Defender' 'RISK' 'Real-time protection is off' 'Turn it back on in Windows Security' } }

# 5. Ports listening on every address (reachable from outside unless a firewall blocks them)
$listen = Get-NetTCPConnection -State Listen | Where-Object { $_.LocalAddress -in @('0.0.0.0', '::') } | Sort-Object LocalPort -Unique
foreach ($c in $listen) {
  $proc = (Get-Process -Id $c.OwningProcess).ProcessName
  $known = @{ 3389 = 'Remote Desktop'; 80 = 'web (reverse proxy)'; 443 = 'web (reverse proxy)'; 135 = 'Windows RPC'; 445 = 'Windows file sharing'; 5985 = 'WinRM'; 8888 = 'proxy gateway' }
  $what = if ($known.ContainsKey([int]$c.LocalPort)) { $known[[int]$c.LocalPort] } else { 'unknown' }
  $st = if ([int]$c.LocalPort -in 80, 443, 3389) { 'INFO' } elseif ([int]$c.LocalPort -in 445, 5985, 8888) { 'RISK' } else { 'CHECK' }
  $fix = if ($st -eq 'INFO') { '' } else { 'If nothing outside needs it: make it listen on 127.0.0.1, or block the port in the firewall' }
  Add-Result ("Open port " + $c.LocalPort) $st ("$proc ($what), listening on all addresses") $fix
}
$hub = Get-NetTCPConnection -State Listen -LocalPort 3080
if ($hub) { if (($hub.LocalAddress | Where-Object { $_ -notin @('127.0.0.1', '::1') })) { Add-Result 'Hub port 3080' 'RISK' 'The hub listens on a public address' 'Set "host": "127.0.0.1" in C:\AmazonHub\config.json' } else { Add-Result 'Hub port 3080' 'OK' 'Only reachable from this machine (behind the reverse proxy)' '' } }

# 6. What the hub runs as
$t = Get-ScheduledTask -TaskName 'AmazonHub-App'
if ($t) { $u = $t.Principal.UserId; $lvl = $t.Principal.RunLevel
  if ($u -match 'SYSTEM' -or $lvl -eq 'Highest') { Add-Result 'Hub runs as' 'CHECK' ("$u, run level $lvl") 'Better: a standard (non-admin) Windows user that can only write to C:\AmazonHub' }
  else { Add-Result 'Hub runs as' 'OK' ("$u, run level $lvl") '' } }

# 7. Accounts
$admins = (Get-LocalGroupMember -Group 'Administrators' | ForEach-Object { $_.Name }) -join ', '
if ($admins) { Add-Result 'Local administrators' 'INFO' $admins 'Remove any you don''t recognise' }
$guest = Get-LocalUser -Name 'Guest'; if ($guest -and $guest.Enabled) { Add-Result 'Guest account' 'RISK' 'Enabled' 'Disable it: Computer Management > Local Users > Guest' }
$adm = Get-LocalUser | Where-Object { $_.SID -like '*-500' }; if ($adm -and $adm.Enabled -and $adm.Name -eq 'Administrator') { Add-Result 'Built-in Administrator' 'CHECK' 'Enabled with the default name "Administrator" (the first name attackers try)' 'Use your own admin account and disable or rename this one' }

# 8. Hub key files
foreach ($k in 'hub.key', 'backup.key', 'sp.key', 'mail.key') { $f = Join-Path 'C:\AmazonHub\data' $k
  if (Test-Path $f) { $acl = (Get-Acl $f).Access | Where-Object { $_.IdentityReference -match 'Everyone|Users$|Authenticated Users' -and $_.FileSystemRights -match 'Read' }
    if ($acl) { Add-Result ("Key file $k") 'RISK' 'Readable by all users on this server' 'Remove Users/Everyone from the file''s Security tab' } else { Add-Result ("Key file $k") 'OK' 'Not readable by ordinary users' '' } } }

# Report
if (-not $isAdmin) { Write-Host "Note: not running as administrator, some checks may say CHECK." -ForegroundColor Yellow }
$results | Sort-Object @{ Expression = { @{ 'RISK' = 0; 'CHECK' = 1; 'INFO' = 2; 'OK' = 3 }[$_.Status] } } | Format-Table -AutoSize -Wrap Area, Status, Detail, Fix
$r = @($results | Where-Object Status -eq 'RISK').Count; $c = @($results | Where-Object Status -eq 'CHECK').Count
Write-Host ("$r risk(s), $c to check. Nothing was changed.") -ForegroundColor $(if ($r) { 'Red' } elseif ($c) { 'Yellow' } else { 'Green' })
