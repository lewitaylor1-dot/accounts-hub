# HubAIO auto-update: keeps every copy of HubAIO on this computer on the hub's latest version.
# Runs at sign-in and every 3 hours (scheduled task "HubAIO auto-update"). Only replaces a folder when the hub has a newer version.
param([Parameter(Mandatory=$true)][string]$Hub, [string]$Key = '')
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ProgressPreference = 'SilentlyContinue'
$dir = Join-Path $env:LOCALAPPDATA 'HubAIO-updater'; New-Item -ItemType Directory -Force $dir | Out-Null
$logf = Join-Path $dir 'update.log'
function Log($m) { $line = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '  ' + $m; Add-Content -Path $logf -Value $line; Write-Host $line }
function Ver($s) { try { return [version]$s } catch { return [version]'0.0.0' } }
$updated = 0; $found = 0; $err = ''; $v = ''
try {
  $zip = Join-Path $dir 'HubAIO.zip'; $new = Join-Path $dir 'new'
  Invoke-WebRequest ($Hub.TrimEnd('/') + '/downloads/HubAIO.zip') -OutFile $zip -UseBasicParsing
  Remove-Item $new -Recurse -Force -ErrorAction SilentlyContinue
  Expand-Archive $zip $new -Force
  $v = (Get-Content (Join-Path $new 'manifest.json') -Raw | ConvertFrom-Json).version
  if (-not $v) { throw 'The download had no version' }
  # every folder HubAIO loads from on this computer: the Multilogin shared folder, and each Chrome / Edge / Brave profile's unpacked copy
  $folders = @{}
  $ml = Join-Path $env:USERPROFILE 'mlx\custom_extensions\mimic\hub-sync'
  if (Test-Path (Join-Path $ml 'manifest.json')) { $folders[$ml] = 'Multilogin' }
  foreach ($root in @((Join-Path $env:LOCALAPPDATA 'Google\Chrome\User Data'), (Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\User Data'), (Join-Path $env:LOCALAPPDATA 'BraveSoftware\Brave-Browser\User Data'))) {
    if (-not (Test-Path $root)) { continue }
    foreach ($p in Get-ChildItem $root -Directory -ErrorAction SilentlyContinue) {
      foreach ($f in 'Secure Preferences', 'Preferences') {
        $fp = Join-Path $p.FullName $f; if (-not (Test-Path $fp)) { continue }
        try { $s = (Get-Content $fp -Raw | ConvertFrom-Json).extensions.settings } catch { continue }
        if (-not $s) { continue }
        foreach ($e in $s.PSObject.Properties) {
          $path = $e.Value.path
          if ($e.Value.location -ne 4 -or -not $path) { continue }
          $m = Join-Path $path 'manifest.json'
          if ((Test-Path $m) -and ((Get-Content $m -Raw | ConvertFrom-Json).name -eq 'HubAIO')) { $folders[$path] = 'Chrome' }
        }
      }
    }
  }
  $found = $folders.Count
  foreach ($d in @($folders.Keys)) {
    $cur = (Get-Content (Join-Path $d 'manifest.json') -Raw | ConvertFrom-Json).version
    if ((Ver $cur) -lt (Ver $v)) {
      Get-ChildItem $d -Force | Remove-Item -Recurse -Force
      Copy-Item (Join-Path $new '*') $d -Recurse -Force
      $updated++; Log ("Updated " + $folders[$d] + " folder " + $d + " from " + $cur + " to " + $v)
    }
  }
  if (-not $updated) { Log ("Checked " + $found + " HubAIO folder(s): all on " + $v) }
} catch { $err = $_.Exception.Message; Log ("Failed: " + $err) }
if ($Key) {
  try { $q = 'k=' + [uri]::EscapeDataString($Key) + '&m=' + [uri]::EscapeDataString($env:COMPUTERNAME) + '&v=' + [uri]::EscapeDataString($v) + '&n=' + $updated + '&f=' + $found + '&e=' + [uri]::EscapeDataString($err)
        Invoke-WebRequest ($Hub.TrimEnd('/') + '/api/updater/ping?' + $q) -UseBasicParsing | Out-Null } catch { Log ("Couldn't tell the hub: " + $_.Exception.Message) }
}
# keep the log short
try { $all = Get-Content $logf; if ($all.Count -gt 300) { $all | Select-Object -Last 200 | Set-Content $logf } } catch { }
