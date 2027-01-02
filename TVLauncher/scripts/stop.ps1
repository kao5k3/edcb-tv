# このフォルダの TVLauncher.exe（「とじる」などのボタンと、無操作の監視）を止める。
# 起動したままだと exe を上書きできない。
$ErrorActionPreference = 'Stop'
$exe = Join-Path (Split-Path $PSScriptRoot) 'TVLauncher.exe'
Get-Process TVLauncher -ErrorAction SilentlyContinue | Where-Object Path -eq $exe |
    ForEach-Object { $_ | Stop-Process; $_.WaitForExit() }
