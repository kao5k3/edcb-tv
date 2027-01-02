# リンクの検査のテスト。TVTest は起動しない。
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition (Get-Content (Join-Path (Split-Path $PSScriptRoot) 'src\Request.cs') -Raw -Encoding UTF8)
$failed = 0
$ok = 'tvlauncher://live/32736/32736/1024', 'tvlauncher://live/4/16592/141/'
$ng = @(
    '', 'tvlauncher://live/1/2', 'tvlauncher://live/1/2/3/4', 'tvlauncher://play/1/2/3',
    'tvlauncher://live/65536/1/1', 'tvlauncher://live/-1/1/1', 'tvlauncher://live/1/1/1?x=1',
    'tvlauncher://live/1/1/1 /d x', 'tvlauncher://live/1/1/1"', "tvlauncher://live/1/1/1`n",
    'tvlauncher://live/１/1/1', 'tvtest://1/1/1', 'http://live/1/1/1'
)
foreach ($url in $ok) { if ($null -eq [TVLauncher.LiveRequest]::Parse($url)) { "NG (拒否された): $url"; $failed++ } }
foreach ($url in $ng) { if ($null -ne [TVLauncher.LiveRequest]::Parse($url)) { "NG (受け付けた): $url"; $failed++ } }
foreach ($url in 'tvlauncher://play/1', 'tvlauncher://play/104/') {
    if ($null -eq [TVLauncher.PlayRequest]::Parse($url)) { "NG (拒否された): $url"; $failed++ }
}
$ngPlay = '', 'tvlauncher://play/', 'tvlauncher://play/-1', 'tvlauncher://play/1/2', 'tvlauncher://play/1?x',
    'tvlauncher://play/1 x', 'tvlauncher://play/1234567890', 'tvlauncher://play/C:\a.ts', "tvlauncher://play/1`n"
foreach ($url in $ngPlay) { if ($null -ne [TVLauncher.PlayRequest]::Parse($url)) { "NG (受け付けた): $url"; $failed++ } }

foreach ($url in 'tvlauncher://home', 'tvlauncher://home/') {
    if (-not [TVLauncher.HomeRequest]::Matches($url)) { "NG (拒否された): $url"; $failed++ }
}
$ngHome = '', 'tvlauncher://home/x', 'tvlauncher://home?x', 'tvlauncher://home x', "tvlauncher://home`n"
foreach ($url in $ngHome) { if ([TVLauncher.HomeRequest]::Matches($url)) { "NG (受け付けた): $url"; $failed++ } }

foreach ($url in 'tvlauncher://sleep', 'tvlauncher://sleep/') {
    if (-not [TVLauncher.SleepRequest]::Matches($url)) { "NG (拒否された): $url"; $failed++ }
}
$ngSleep = '', 'tvlauncher://sleep/x', 'tvlauncher://sleep?x', 'tvlauncher://sleep x', "tvlauncher://sleep`n"
foreach ($url in $ngSleep) { if ([TVLauncher.SleepRequest]::Matches($url)) { "NG (受け付けた): $url"; $failed++ } }

if ([TVLauncher.FileRequest]::Parse('tvlauncher://file/a%2Fb%20%231.ts') -cne 'a/b #1.ts') { 'NG (file の解読)'; $failed++ }
$ngFile = '', 'tvlauncher://file/', 'tvlauncher://file/a b.ts', 'tvlauncher://file/a/b.ts', "tvlauncher://file/a.ts`n", 'tvlauncher://file/a.ts?x'
foreach ($url in $ngFile) { if ($null -ne [TVLauncher.FileRequest]::Parse($url)) { "NG (受け付けた): $url"; $failed++ } }

function Test-Resolve($path, $expected) {
    $actual = [TVLauncher.FileRequest]::Resolve($path, '\\pc\Videos\')
    if ([string]$actual -ne [string]$expected) { "NG (ライブラリ): $path -> $actual"; $script:failed++ }
}
Test-Resolve 'テレビ/a b #1.ts' '\\pc\Videos\テレビ\a b #1.ts'
Test-Resolve 'a.MPG' '\\pc\Videos\a.MPG'
foreach ($bad in '../a.ts', 'a/../../b.ts', '/a.ts', 'a//b.ts', 'C:/a.ts', 'a\..\b.ts', 'a.exe', 'a.ts.bat', 'a".ts', "a`n.ts") { Test-Resolve $bad $null }

function Test-Map($path, $expected) {
    $actual = [TVLauncher.RecordedPath]::Map($path, 'D:\Videos\', '\\pc\Videos')
    if ([string]$actual -ne [string]$expected) { "NG (パス): $path -> $actual"; $script:failed++ }
}
Test-Map 'D:\Videos\テレビ\a b.ts' '\\pc\Videos\テレビ\a b.ts'
Test-Map 'd:\videos\a.m2ts' '\\pc\Videos\a.m2ts'
Test-Map 'D:\Videos2\a.ts' $null
Test-Map 'D:\Videos\..\Windows\a.ts' $null
Test-Map 'D:\Videos\a.exe' $null
Test-Map 'D:\Videos\a".ts' $null
Test-Map 'C:\a.ts' $null

$dir = Join-Path ([IO.Path]::GetTempPath()) ([IO.Path]::GetRandomFileName())
$null = New-Item -ItemType Directory $dir
foreach ($name in 'both.ts', 'both.mp4', 'only [1].mp4', 'a.m2ts.mp4') { $null = New-Item -ItemType File -Path $dir -Name $name }
function Test-Prefer($name, $expected) {
    $actual = [TVLauncher.RecordedPath]::PreferExisting("$dir\$name")
    if ($actual -cne "$dir\$expected") { "NG (mp4 の代替): $name -> $actual"; $script:failed++ }
}
Test-Prefer 'both.ts' 'both.ts'
Test-Prefer 'only [1].ts' 'only [1].mp4'
Test-Prefer 'only [1].TS' 'only [1].mp4'
Test-Prefer 'none.ts' 'none.ts'
Test-Prefer 'a.m2ts' 'a.m2ts'
Remove-Item -LiteralPath $dir -Recurse -Force

function Test-BonDriver($setting, $nid, $expected) {
    $actual = [TVLauncher.BonDriver]::Choose($setting, $nid)
    if ($actual -cne $expected) { "NG (BonDriver): $setting $nid -> $actual"; $script:failed++ }
}
foreach ($nid in 32736, 4, 6) { Test-BonDriver 'A.dll' $nid 'A.dll' }
Test-BonDriver 'T.dll,S.dll' 0x7880 'T.dll'
Test-BonDriver 'T.dll,S.dll' 0x7FE8 'T.dll'
foreach ($nid in 4, 6, 7) { Test-BonDriver 'T.dll,S.dll' $nid 'S.dll' }
Test-BonDriver ' "C:\a b\T.dll" , "C:\a b\S.dll" ' 4 'C:\a b\S.dll'
foreach ($bad in '', ',', 'a,b,c') {
    try { $null = [TVLauncher.BonDriver]::Choose($bad, 4); "NG (BonDriver を受け付けた): $bad"; $failed++ } catch { }
}

if ($failed) { throw "$failed 件失敗" }
"OK: $($ok.Count + $ng.Count + 2 + $ngPlay.Count + 2 + $ngHome.Count + 2 + $ngSleep.Count + 1 + $ngFile.Count + 12 + 7 + 5 + 12) 件"
