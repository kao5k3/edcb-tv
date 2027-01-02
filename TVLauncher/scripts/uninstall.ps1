# install.ps1 と autostart.ps1 で追加したものを消す。
$ErrorActionPreference = 'Stop'
$ini = Join-Path (Split-Path $PSScriptRoot) 'config.ini'
# exe が起動したままだとフォルダを消せないので止める
& (Join-Path $PSScriptRoot 'stop.ps1')
$task = Get-ScheduledTask -TaskName 'TVLauncher autostart' -ErrorAction SilentlyContinue
if ($task) { $task | Unregister-ScheduledTask -Confirm:$false }
if (Test-Path $ini) {
    $name = (Get-Content $ini -Encoding UTF8 | Where-Object { $_ -match '^\s*ShortcutName\s*=' }) -replace '^\s*ShortcutName\s*=\s*|\s*$', ''
    if ($name) {
        $lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) "$name.lnk"
        if (Test-Path $lnk) { Remove-Item $lnk }
    }
}
if (Test-Path 'HKCU:\Software\Classes\tvlauncher') { Remove-Item 'HKCU:\Software\Classes\tvlauncher' -Recurse }
'解除しました。'
