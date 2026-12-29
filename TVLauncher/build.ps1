# Windows 付属の C# コンパイラで bin\TVLauncher.exe を作る（追加の導入は不要）。
$ErrorActionPreference = 'Stop'
$csc = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$bin = Join-Path $PSScriptRoot 'bin'
New-Item -ItemType Directory -Force $bin | Out-Null
& $csc /nologo /codepage:65001 /target:winexe /optimize+ "/out:$bin\TVLauncher.exe" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll "$PSScriptRoot\src\Request.cs" "$PSScriptRoot\src\Program.cs" "$PSScriptRoot\src\CloseButton.cs" "$PSScriptRoot\src\Windows.cs" "$PSScriptRoot\src\Player.cs"
if ($LASTEXITCODE -ne 0) { throw 'ビルドに失敗しました。' }
"作成しました: $bin\TVLauncher.exe"
