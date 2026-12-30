# Windows 付属の C# コンパイラで、このフォルダに TVLauncher.exe を作る（追加の導入は不要）。
$ErrorActionPreference = 'Stop'
$csc = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$exe = Join-Path $PSScriptRoot 'TVLauncher.exe'
# 「とじる」などのボタンが出ていると exe が起動したままで上書きできないので止める
Get-Process TVLauncher -ErrorAction SilentlyContinue | Where-Object Path -eq $exe |
    ForEach-Object { $_ | Stop-Process; $_.WaitForExit() }
& $csc /nologo /codepage:65001 /target:winexe /optimize+ "/out:$exe" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll "$PSScriptRoot\src\Request.cs" "$PSScriptRoot\src\Program.cs" "$PSScriptRoot\src\CloseButton.cs" "$PSScriptRoot\src\Windows.cs" "$PSScriptRoot\src\Player.cs"
if ($LASTEXITCODE -ne 0) { throw 'ビルドに失敗しました。' }
"作成しました: $exe"
