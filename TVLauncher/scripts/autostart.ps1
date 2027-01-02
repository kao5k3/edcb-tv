# ログオンしたときとスリープから復帰したときに「テレビ」の画面が出て、無操作のときにスリープする
# 監視が動くように、タスク スケジューラに登録する（再生PC向け。管理者権限は不要）。
# -Remove を付けると登録を解除する。
param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$name = 'TVLauncher autostart'

if ($Remove) {
    & (Join-Path $PSScriptRoot 'stop.ps1')
    $task = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
    if (-not $task) { '登録されていません。'; return }
    $task | Unregister-ScheduledTask -Confirm:$false
    '自動起動の登録を解除しました。'
    return
}

$exe = Join-Path (Split-Path $PSScriptRoot) 'TVLauncher.exe'
if (-not (Test-Path $exe)) { throw '先に install.bat を実行してください。' }
$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name

# ネットワークがつながる前に開くとエラーの画面になるので、少し待つ
$logon = New-ScheduledTaskTrigger -AtLogOn -User $user
$logon.Delay = 'PT10S'
# スリープからの復帰で記録されるイベント。2つ目は、モダン スタンバイの PC 向け
$query = @"
<QueryList><Query Id="0" Path="System">
<Select Path="System">*[System[Provider[@Name='Microsoft-Windows-Power-Troubleshooter'] and EventID=1]]</Select>
<Select Path="System">*[System[Provider[@Name='Microsoft-Windows-Kernel-Power'] and EventID=507]]</Select>
</Query></QueryList>
"@
$class = Get-CimClass -Namespace Root/Microsoft/Windows/TaskScheduler -ClassName MSFT_TaskEventTrigger
$resume = New-CimInstance -CimClass $class -ClientOnly -Property @{ Subscription = $query; Enabled = $true; Delay = 'PT5S' }

# デスクトップの「テレビ」アイコンと同じ動作をしてから、無操作の監視を始める（起動済みなら何もしない）
$actions = (New-ScheduledTaskAction -Execute $exe -Argument 'tvlauncher://home'),
    (New-ScheduledTaskAction -Execute $exe -Argument '--watch')
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive
# ここから開いたブラウザーが時間で止められず、次の復帰でも動くようにする。
# 優先度は、指定しないと「通常以下」になってブラウザーにも引き継がれる
$settings = New-ScheduledTaskSettingsSet -MultipleInstances Parallel -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -Priority 4 -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$null = Register-ScheduledTask -TaskName $name -Action $actions -Trigger $logon, $resume `
    -Principal $principal -Settings $settings -Force
# 次のログオンを待たずに監視を始める
Start-Process $exe -ArgumentList '--watch'
'ログオンとスリープ復帰で「テレビ」の画面が出るように登録し、無操作の監視を始めました。'
'解除するときは autostart-uninstall.bat を実行します。'
