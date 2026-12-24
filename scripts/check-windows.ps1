# Installs "Snow Pals Setup.exe" as a person would (silently), runs it, installs over the top, uninstalls, and fails if any
# of that is wrong. Made for a throwaway build computer: it installs and removes things for the signed-in user.
$ErrorActionPreference = 'Stop'
$setup = Join-Path $PWD 'dist/out/Snow Pals Setup.exe'
$id = 'uk.snowpals.app'
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$desktop = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Snow Pals.lnk'
$start = Join-Path ([Environment]::GetFolderPath('Programs')) 'Snow Pals.lnk'
$kept = Join-Path $env:APPDATA 'Snow Pals\pets\kept.txt'

function Check($ok, $what) { if (-not $ok) { throw "FAILED: $what" }; Write-Host "ok: $what" }
function Entry { Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' | Get-ItemProperty | Where-Object { $_.DisplayName -eq 'Snow Pals' } }
function Install { $p = Start-Process $setup -ArgumentList '/S' -PassThru; if (-not $p.WaitForExit(180000)) { throw 'FAILED: the installer did not finish' }; Check ($p.ExitCode -eq 0) "the installer finished ($($p.ExitCode))" }
function Running { @(Get-Process -Name 'Snow Pals' -ErrorAction SilentlyContinue) }
function Helper { $ids = (Running).Id; @(Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $ids -contains $_.ParentProcessId }) }

Install
$entry = Entry
Check ($null -ne $entry) '"Snow Pals" is in Installed apps'
$uninstall = [regex]::Match($entry.UninstallString, '"([^"]+)"').Groups[1].Value
$dir = Split-Path $uninstall
$exe = Join-Path $dir 'Snow Pals.exe'
Check (Test-Path $exe) 'the app is there'
Check (Test-Path $desktop) 'the desktop shortcut is there'
Check (Test-Path $start) 'the Start menu entry is there'
Check (-not (Test-Path (Join-Path $dir 'resources\app-update.yml'))) 'there is no updater'

$env:SNOWPALS_DATA = Join-Path $env:RUNNER_TEMP 'pals-data'
Start-Process $exe
Start-Sleep 20
Check ((Running).Count -gt 0) 'still running after 20 seconds'
Check ((Helper).Count -gt 0) 'its PowerShell helper is running'
$before = (Running).Id

# What "Start with the computer" writes, and a pet someone made.
Set-ItemProperty $run -Name $id -Value "`"$exe`""
New-Item -ItemType Directory -Force (Split-Path $kept) | Out-Null
Set-Content $kept 'mine'

Install
Check (@((Running).Id | Where-Object { $before -contains $_ }).Count -eq 0) 'installing over a running copy closed it'
Check (Test-Path $exe) 'the app is there after installing again'
Check ($null -ne (Get-ItemProperty $run).$id) '"Start with the computer" survives installing again'
Running | Stop-Process -Force

Start-Process $uninstall -ArgumentList '/S', '/currentuser'
# The uninstaller hands over to a copy of itself and returns at once.
foreach ($i in 1..90) { if (-not (Test-Path $exe) -and $null -eq (Entry)) { break }; Start-Sleep 1 }
Start-Sleep 5
Check (-not (Test-Path $exe)) 'uninstalled: the app is gone'
Check ($null -eq (Entry)) 'uninstalled: gone from Installed apps'
Check (-not (Test-Path $desktop)) 'uninstalled: the desktop shortcut is gone'
Check (-not (Test-Path $start)) 'uninstalled: the Start menu entry is gone'
Check ($null -eq (Get-ItemProperty $run).$id) 'uninstalled: "Start with the computer" is gone'
Check (Test-Path $kept) 'uninstalled: made pets are kept'
