# install.ps1 と autostart.ps1 で追加したものを消す。
$ErrorActionPreference = 'Stop'
$dest = Join-Path $env:LOCALAPPDATA 'TVLauncher'
$ini = Join-Path $dest 'config.ini'
# 「とじる」ボタンが動いていると exe を消せないので止める
Get-Process TVLauncher -ErrorAction SilentlyContinue | Where-Object Path -eq (Join-Path $dest 'TVLauncher.exe') | Stop-Process
$task = Get-ScheduledTask -TaskName 'TVLauncher autostart' -ErrorAction SilentlyContinue
if ($task) { $task | Unregister-ScheduledTask -Confirm:$false }
if (Test-Path $ini) {
    $name = (Get-Content $ini -Encoding UTF8 | Where-Object { $_ -match '^ShortcutName=' }) -replace '^ShortcutName=', ''
    if ($name) {
        $lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) "$name.lnk"
        if (Test-Path $lnk) { Remove-Item $lnk }
    }
}
if (Test-Path 'HKCU:\Software\Classes\tvlauncher') { Remove-Item 'HKCU:\Software\Classes\tvlauncher' -Recurse }
foreach ($file in 'TVLauncher.exe', 'config.ini') {
    $path = Join-Path $dest $file
    if (Test-Path $path) { Remove-Item $path }
}
'解除しました。'
