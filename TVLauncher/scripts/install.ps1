# 再生PCに TVLauncher を入れる（現在のユーザーのみ。管理者権限は不要）。
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$ini = Join-Path $root 'config.ini'
if (-not (Test-Path $ini)) { throw 'config.sample.ini を config.ini にコピーして、内容を確認してください。' }
$config = @{}
foreach ($line in Get-Content $ini -Encoding UTF8) {
    if ($line -match '^\s*([^;=]+?)\s*=\s*(.*?)\s*$') { $config[$Matches[1]] = $Matches[2] }
}
if (-not $config.TVTestPath -or -not (Test-Path $config.TVTestPath)) { throw "config.ini の TVTestPath が見つかりません: $($config.TVTestPath)" }

# BrowserPath が空なら Edge、なければ Chrome を使う
$browser = $config.BrowserPath
if (-not $browser) {
    $browser = @(
        foreach ($root in ${env:ProgramFiles(x86)}, $env:ProgramFiles) {
            if ($root) { Join-Path $root 'Microsoft\Edge\Application\msedge.exe' }
        }
        foreach ($root in $env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA) {
            if ($root) { Join-Path $root 'Google\Chrome\Application\chrome.exe' }
        }
    ) | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $browser -or -not (Test-Path $browser)) { throw "ブラウザーが見つかりません。config.ini の BrowserPath を確認してください: $browser" }
if ($config.StartUrl -notmatch '^https?://[^<>"\s]+$') { throw 'config.ini の StartUrl を確認してください。' }

# 再生ソフトがないPCでもテレビは使えるので、止めずに知らせる
if (-not $config.PlayerPath -or -not (Test-Path $config.PlayerPath)) {
    Write-Warning "config.ini の PlayerPath が見つからないため、録画の再生は使えません: $($config.PlayerPath)"
}

& (Join-Path $PSScriptRoot 'build.ps1')
# TVLauncher フォルダの exe と config.ini を、そのまま使う
$exe = Join-Path $root 'TVLauncher.exe'

$key = 'HKCU:\Software\Classes\tvlauncher'
New-Item -Path "$key\shell\open\command" -Force | Out-Null
Set-Item -Path $key -Value 'URL:TVLauncher'
New-ItemProperty -Path $key -Name 'URL Protocol' -Value '' -Force | Out-Null
Set-Item -Path "$key\shell\open\command" -Value "`"$exe`" `"%1`""

$lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) "$($config.ShortcutName).lnk"
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
# ブラウザーを直接起動すると最大化されないことがあるので、TVLauncher から開く
$shortcut.TargetPath = $exe
$shortcut.Arguments = 'tvlauncher://home'
$shortcut.IconLocation = "$browser,0"
$shortcut.Save()
"ブラウザー: $browser"
"登録しました。デスクトップの「$($config.ShortcutName)」から開いてください。"
