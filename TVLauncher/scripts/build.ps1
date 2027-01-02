# Windows 付属の C# コンパイラで、TVLauncher フォルダに TVLauncher.exe を作る（追加の導入は不要）。
$ErrorActionPreference = 'Stop'
$csc = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$root = Split-Path $PSScriptRoot
$exe = Join-Path $root 'TVLauncher.exe'
# exe が起動したままだと上書きできないので止める
& (Join-Path $PSScriptRoot 'stop.ps1')
& $csc /nologo /codepage:65001 /target:winexe /optimize+ "/out:$exe" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll "$root\src\Request.cs" "$root\src\Program.cs" "$root\src\CloseButton.cs" "$root\src\Windows.cs" "$root\src\Player.cs" "$root\src\Countdown.cs" "$root\src\IdleWatch.cs"
if ($LASTEXITCODE -ne 0) { throw 'ビルドに失敗しました。' }
"作成しました: $exe"
