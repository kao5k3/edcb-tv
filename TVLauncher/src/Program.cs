using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace TVLauncher
{
    static class Program
    {
        [STAThread]
        static int Main(string[] args)
        {
            LiveRequest request = args.Length == 1 ? LiveRequest.Parse(args[0]) : null;
            int? play = args.Length == 1 ? PlayRequest.Parse(args[0]) : null;
            bool home = args.Length == 1 && HomeRequest.Matches(args[0]);
            bool sleep = args.Length == 1 && SleepRequest.Matches(args[0]);
            string file = args.Length == 1 ? FileRequest.Parse(args[0]) : null;
            string configPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "config.ini");
            // 自動起動のタスクだけが使う指定。画面のリンクは tvlauncher: で始まるので、ここには来ない
            if (args.Length == 1 && args[0] == "--watch")
            {
                IdleWatch.Run(configPath);
                return 0;
            }
            if (request == null && play == null && file == null && !home && !sleep) return 2;

            try
            {
                Dictionary<string, string> config = ReadConfig(configPath);
                string configured;
                if (!config.TryGetValue("BrowserPath", out configured) || configured.Length == 0)
                    config["BrowserPath"] = FindBrowser();
                if (sleep)
                {
                    SleepWithCountdown(config);
                    return 0;
                }
                if (home)
                {
                    Windows.OpenHome(Get(config, "BrowserPath"), Get(config, "StartUrl"));
                    return 0;
                }
                if (file != null || play != null)
                {
                    if (file != null) Player.PlayFile(config, file);
                    else Player.Play(config, play.Value);
                    if (IsOn(config, "CloseButton"))
                        ShowCloseButton("Player", Get(config, "PlayerPath"), config, null, null, false, true);
                    return 0;
                }
                string tvtest = Get(config, "TVTestPath");
                // 起動中なら TVTest の /s 指定により、そのウィンドウで選局される
                ProcessStartInfo info = new ProcessStartInfo(tvtest);
                info.Arguments = string.Format("{0} /d \"{1}\" /nid {2} /tsid {3} /sid {4}",
                    Get(config, "Options"), BonDriver.Choose(Get(config, "BonDriver"), request.Nid), request.Nid, request.Tsid, request.Sid);
                info.WorkingDirectory = Path.GetDirectoryName(tvtest);
                info.UseShellExecute = false;
                Process.Start(info);
                Windows.ShowTvTest(tvtest);

                if (IsOn(config, "CloseButton"))
                {
                    string browser, url;
                    Action openNow = null, openGuide = null;
                    if (config.TryGetValue("BrowserPath", out browser) && File.Exists(browser)
                        && config.TryGetValue("StartUrl", out url) && url.Length > 0)
                    {
                        if (IsOn(config, "BackButton"))
                            openNow = delegate { Windows.OpenView(browser, url, tvtest, "#now"); };
                        if (IsOn(config, "ProgramGuideButton"))
                            openGuide = delegate { Windows.OpenView(browser, url, tvtest, "#guide"); };
                    }
                    ShowCloseButton("TVTest", tvtest, config, openNow, openGuide,
                        IsOn(config, "ChannelButtons"), false);
                }
                return 0;
            }
            catch (Exception e)
            {
                MessageBox.Show((sleep ? "スリープできませんでした。" : play != null || file != null ? "録画を再生できませんでした。" : "テレビを開けませんでした。") + "\n\n" + e.Message, "TVLauncher",
                    MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return 1;
            }
        }

        // BrowserPath が空のときに使うブラウザー。Edge、なければ Chrome（install.ps1 と同じ順）
        static string FindBrowser()
        {
            const string edge = @"Microsoft\Edge\Application\msedge.exe";
            const string chrome = @"Google\Chrome\Application\chrome.exe";
            string[,] candidates = {
                { "ProgramFiles(x86)", edge }, { "ProgramFiles", edge },
                { "ProgramFiles", chrome }, { "ProgramFiles(x86)", chrome }, { "LOCALAPPDATA", chrome }
            };
            for (int i = 0; i < candidates.GetLength(0); i++)
            {
                string root = Environment.GetEnvironmentVariable(candidates[i, 0]);
                if (string.IsNullOrEmpty(root)) continue;
                string path = Path.Combine(root, candidates[i, 1]);
                if (File.Exists(path)) return path;
            }
            return "";
        }

        // 画面の電源ボタン。カウントダウンは1つだけ出す
        static void SleepWithCountdown(Dictionary<string, string> config)
        {
            bool first;
            using (new Mutex(true, @"Local\TVLauncher.SleepCountdown", out first))
            {
                if (!first) return;
                CloseButton.SetProcessDPIAware();
                if (Countdown.Run(Number(config, "SleepCountdownSeconds", 10), false)) Sleep(config);
            }
        }

        // TVTest と再生ソフトを閉じてからスリープする。「テレビ」の画面を含め、ほかのアプリは閉じない
        public static void Sleep(Dictionary<string, string> config)
        {
            Windows.Close(Get(config, "TVTestPath"));
            string player;
            if (config.TryGetValue("PlayerPath", out player) && player.Length > 0) Windows.Close(player);
            if (!Application.SetSuspendState(PowerState.Suspend, false, false))
                throw new InvalidOperationException("Windows がスリープを受け付けませんでした。");
        }

        // ボタンを出すプロセスは1つだけ。2回目以降は選局したら終了する
        static void ShowCloseButton(string name, string path, Dictionary<string, string> config,
            Action openNow, Action openGuide, bool withChannelButtons, bool fullscreenOnly)
        {
            bool first;
            using (new Mutex(true, @"Local\TVLauncher.CloseButton." + name, out first))
            {
                if (!first) return;
                CloseButton.SetProcessDPIAware();
                // 前後へ移動するボタンは、操作を送れる MPC-BE だけ
                bool withSkipButtons = name == "Player" && IsOn(config, "SkipButtons")
                    && Path.GetFileName(path).StartsWith("mpc-be", StringComparison.OrdinalIgnoreCase);
                using (CloseButton button = new CloseButton(path, Number(config, "CloseButtonShowDistance", 100),
                    Number(config, "CloseButtonHideMs", 750), openNow, openGuide, withChannelButtons, fullscreenOnly, withSkipButtons))
                {
                    button.Start();
                    Application.Run();
                }
            }
        }

        // 指定がないか 0 以上の数字でなければ fallback
        public static int Number(Dictionary<string, string> config, string key, int fallback)
        {
            string value;
            int number;
            return config.TryGetValue(key, out value) && int.TryParse(value, out number) && number >= 0 ? number : fallback;
        }

        // off と書かれていなければ出す
        static bool IsOn(Dictionary<string, string> config, string key)
        {
            string value;
            return !config.TryGetValue(key, out value) || value != "off";
        }

        public static Dictionary<string, string> ReadConfig(string path)
        {
            Dictionary<string, string> config = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (string line in File.ReadAllLines(path, Encoding.UTF8))
            {
                string s = line.Trim();
                int eq = s.IndexOf('=');
                if (eq <= 0 || s.StartsWith(";")) continue;
                config[s.Substring(0, eq).Trim()] = s.Substring(eq + 1).Trim();
            }
            return config;
        }

        public static string Get(Dictionary<string, string> config, string key)
        {
            string value;
            if (!config.TryGetValue(key, out value) || value.Length == 0)
                throw new InvalidDataException("config.ini に " + key + " がありません。");
            return value;
        }
    }
}
