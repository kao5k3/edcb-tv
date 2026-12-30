using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

namespace TVLauncher
{
    // 操作がないまま IdleSleepSeconds が過ぎたら、カウントダウンしてスリープする。
    // 自動起動のタスクが --watch を付けて起動し、ログオンしている間は動き続ける。
    static class IdleWatch
    {
        // これより長くタイマーが止まっていたら、スリープから復帰したとみなして数え直す
        const int GapMs = 10000;

        [StructLayout(LayoutKind.Sequential)]
        struct LastInputInfo { public uint Size, Time; }

        [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LastInputInfo info);

        // 最後にマウスかキーを操作した時刻（Environment.TickCount と同じ基準のミリ秒）
        public static uint LastInput()
        {
            LastInputInfo info = new LastInputInfo();
            info.Size = (uint)Marshal.SizeOf(typeof(LastInputInfo));
            return GetLastInputInfo(ref info) ? info.Time : Now();
        }

        static uint Now()
        {
            return (uint)Environment.TickCount;
        }

        // 2つ目は何もしないで終了する
        public static void Run(string configPath)
        {
            bool first;
            using (new Mutex(true, @"Local\TVLauncher.IdleWatch", out first))
            {
                if (!first) return;
                CloseButton.SetProcessDPIAware();
                uint from = Now(); // 数え始め
                uint previous = from;
                System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
                timer.Interval = 1000;
                timer.Tick += delegate
                {
                    uint now = Now();
                    if (now - previous > GapMs) from = now;
                    previous = now;

                    // 変更がすぐ反映するように毎回読む。書き換えの途中で読めないときは次の回にする
                    Dictionary<string, string> config;
                    try { config = Program.ReadConfig(configPath); }
                    catch (IOException) { return; }

                    int limit = Program.Number(config, "IdleSleepSeconds", 7200);
                    uint idle = Math.Min(now - LastInput(), now - from);
                    if (limit == 0 || idle < limit * 1000L) return;

                    timer.Stop();
                    try
                    {
                        if (Countdown.Run(Program.Number(config, "IdleSleepCountdownSeconds", 60), true))
                            Program.Sleep(config);
                    }
                    catch (Exception e)
                    {
                        MessageBox.Show("スリープできませんでした。\n\n" + e.Message, "TVLauncher",
                            MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    }
                    from = previous = Now();
                    timer.Start();
                };
                timer.Start();
                Application.Run();
            }
        }
    }
}
