# Amazon Accounts Hub: get HTTPS (Caddy) running in the background and keep it running.
# Run on the VPS in PowerShell as Administrator. Keeps your HTTPS certificate and settings.
$Dest = 'C:\AmazonHub'; $caddy = "$Dest\caddy\caddy.exe"; $cf = "$Dest\caddy\Caddyfile"; $d = $Dest -replace '\\', '/'
if (-not (Test-Path $caddy)) { Write-Host "Caddy not found at $caddy" -ForegroundColor Red; exit 1 }
function Listening { [bool](Get-NetTCPConnection -LocalPort 443 -State Listen -ErrorAction SilentlyContinue) }
function StopAll {
  Stop-ScheduledTask -TaskName 'AmazonHub-Caddy' -ErrorAction SilentlyContinue
  Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" | Where-Object { $_.CommandLine -like '*caddy*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  & taskkill /F /IM caddy.exe /T 2>$null | Out-Null; Start-Sleep 3
}
function WaitUp($secs) { for ($i = 0; $i -lt $secs; $i++) { Start-Sleep 1; if (Listening) { return $true } }; return $false }
function Register($principal) {
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable -MultipleInstances IgnoreNew
  $action = New-ScheduledTaskAction -Execute $caddy -Argument "run --config `"$cf`" --adapter caddyfile" -WorkingDirectory "$Dest\caddy"
  Register-ScheduledTask -TaskName 'AmazonHub-Caddy' -Action $action -Trigger (New-ScheduledTaskTrigger -AtStartup) -Settings $settings -Principal $principal -Force | Out-Null
  Start-ScheduledTask -TaskName 'AmazonHub-Caddy'
}

Write-Host "Stopping every running Caddy..."; if (Get-Service AmazonHubCaddy -ErrorAction SilentlyContinue) { Stop-Service AmazonHubCaddy -Force -ErrorAction SilentlyContinue }; StopAll
$domain = ((Get-Content $cf | Where-Object { $_ -match '^\s*[A-Za-z0-9.-]+\.[A-Za-z]{2,}\s*\{' } | Select-Object -First 1) -replace '\s*\{.*$', '').Trim()
if (-not $domain) { $domain = 'hub.taylorcrest.co.uk' }
@"
{
	storage file_system {
		root $d/caddy/data/caddy
	}
	log {
		output file $d/logs/caddy-server.log {
			roll_size 10MiB
			roll_keep 5
		}
	}
}
$domain {
	encode gzip
	reverse_proxy 127.0.0.1:3080
	log {
		output file $d/logs/access.log {
			roll_size 10MiB
			roll_keep 5
		}
	}
}
"@ | Set-Content $cf -Encoding ASCII
& $caddy validate --config $cf --adapter caddyfile *> $null
if ($LASTEXITCODE -ne 0) { Write-Host "Caddyfile check failed:" -ForegroundColor Red; & $caddy validate --config $cf --adapter caddyfile 2>&1 | Select-Object -Last 3; exit 1 }

# Task Scheduler starts of Caddy get stuck on this VPS, so run it as a real Windows service (Caddy supports this natively)
$svc = 'AmazonHubCaddy'
Unregister-ScheduledTask -TaskName 'AmazonHub-Caddy' -Confirm:$false -ErrorAction SilentlyContinue
if (Get-Service $svc -ErrorAction SilentlyContinue) { Stop-Service $svc -Force -ErrorAction SilentlyContinue; & sc.exe delete $svc | Out-Null; Start-Sleep 2 }
StopAll
Write-Host "Try 1: Windows service..."
New-Service -Name $svc -DisplayName 'Amazon Hub HTTPS (Caddy)' -Description 'Serves the Accounts Hub over HTTPS' -StartupType Automatic -BinaryPathName "`"$caddy`" run --config `"$cf`" --adapter caddyfile" | Out-Null
& sc.exe failure $svc reset= 86400 actions= restart/30000/restart/30000/restart/60000 | Out-Null
try { Start-Service $svc -ErrorAction Stop } catch { Write-Host "  service start: $($_.Exception.Message)" }
if (WaitUp 30) { Write-Host "Hub is online: https://$domain (Windows service '$svc', starts with the VPS)" -ForegroundColor Green; exit 0 }

Write-Host "Try 2: start with your login session..."
Stop-Service $svc -Force -ErrorAction SilentlyContinue; & sc.exe delete $svc | Out-Null; StopAll
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
$action = New-ScheduledTaskAction -Execute $caddy -Argument "run --config `"$cf`" --adapter caddyfile" -WorkingDirectory "$Dest\caddy"
Register-ScheduledTask -TaskName 'AmazonHub-Caddy' -Action $action -Trigger (New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME") -Settings $settings -Principal (New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Highest) -Force | Out-Null
Start-Process $caddy -ArgumentList "run --config `"$cf`" --adapter caddyfile" -WindowStyle Hidden
if (WaitUp 30) { Write-Host "Hub is online: https://$domain (starts when $env:USERNAME logs in: close Remote Desktop with the X, don't Sign out)" -ForegroundColor Green; exit 0 }

Write-Host "Still not listening. Running Caddy here for 20 seconds to see why..." -ForegroundColor Yellow; StopAll
$out = "$env:TEMP\caddy-test.txt"
$p = Start-Process $caddy -ArgumentList "run --config `"$cf`" --adapter caddyfile" -RedirectStandardError $out -PassThru -WindowStyle Hidden
$ok = WaitUp 20; Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
Write-Host "Listening when run directly: $ok"
Get-Content $out -Tail 15
Write-Host "Paste everything above to Claude." -ForegroundColor Yellow
