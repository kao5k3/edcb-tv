using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace TVLauncher
{
    // ほかのアプリのウィンドウを探して、前面に出したり閉じたりする。
    static class Windows
    {
        delegate bool EnumProc(IntPtr window, IntPtr parameter);

        [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc proc, IntPtr parameter);
        [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
        [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
        [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int command);
        [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int max);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder text, int max);
        [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int cx, int cy, uint flags);
        [DllImport("user32.dll")] static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);

        /// <summary>画面の index.html の title。アプリ表示のウィンドウ名になる。</summary>
        const string PageTitle = "テレビ";

        // 「テレビ」の画面を手前に開く。view は開く画面（#now や #guide）。開いている画面は外から
        // 切り替えられないので、いったん閉じて、画面を指定して開き直す。
        public static void OpenView(string browserPath, string startUrl, string tvtestPath, string view)
        {
            // 全画面の TVTest は最前面の指定になっていて画面が隠れるので、指定を外す
            foreach (Process p in FindProcesses(tvtestPath))
                foreach (IntPtr window in VisibleWindows(p.Id))
                    SetWindowPos(window, new IntPtr(-2) /* NOTOPMOST */, 0, 0, 0, 0, 0x0013 /* NOSIZE|NOMOVE|NOACTIVATE */);

            ClosePages(browserPath);
            OpenPage(browserPath, startUrl.Split('#')[0] + view);
        }

        // 「テレビ」の画面を閉じて、閉じ終わるまで少し待つ
        public static void ClosePages(string browserPath)
        {
            string name = Path.GetFileNameWithoutExtension(browserPath);
            foreach (IntPtr page in FindPages(name))
                PostMessage(page, 0x0010 /* CLOSE */, IntPtr.Zero, IntPtr.Zero);
            for (int i = 0; i < 20 && FindPages(name).Count > 0; i++) Thread.Sleep(100);
        }

        // デスクトップのアイコンから「テレビ」の画面を開く。開いていれば、それを手前に出す
        public static void OpenHome(string browserPath, string startUrl)
        {
            List<IntPtr> pages = FindPages(Path.GetFileNameWithoutExtension(browserPath));
            if (pages.Count > 0) Maximize(pages[0]);
            else OpenPage(browserPath, startUrl);
        }

        static void OpenPage(string browserPath, string url)
        {
            ProcessStartInfo info = new ProcessStartInfo(browserPath);
            info.Arguments = "--app=" + url + " --start-maximized";
            info.UseShellExecute = false;
            Process.Start(info);

            // ブラウザーが起動済みだと最大化の指定が効かないことがあるので、ここで行う。
            // ウィンドウ名は画面を読み込んでから付くので、遅いPCを考えて長めに待つ
            string name = Path.GetFileNameWithoutExtension(browserPath);
            for (int i = 0; i < 150; i++)
            {
                Thread.Sleep(100);
                List<IntPtr> pages = FindPages(name);
                if (pages.Count == 0) continue;
                Maximize(pages[0]);
                return;
            }
        }

        static void Maximize(IntPtr window)
        {
            ShowWindow(window, 3 /* MAXIMIZE */);
            SetForegroundWindow(window);
        }

        // フォーカスを移さずに、最前面の指定があるウィンドウの中でも手前にする
        public static void KeepOnTop(IntPtr window)
        {
            SetWindowPos(window, new IntPtr(-1) /* TOPMOST */, 0, 0, 0, 0, 0x0013 /* NOSIZE|NOMOVE|NOACTIVATE */);
        }

        // 起動中の TVTest を前面に出す（番組表などの後ろにあると、選局しても見えない）
        public static void ShowTvTest(string tvtestPath)
        {
            foreach (Process p in FindProcesses(tvtestPath))
            {
                IntPtr target = IntPtr.Zero;
                foreach (IntPtr window in VisibleWindows(p.Id))
                {
                    StringBuilder name = new StringBuilder(64);
                    GetClassName(window, name, name.Capacity);
                    if (name.ToString() == "TVTest Fullscreen") target = window;
                }
                if (target == IntPtr.Zero) target = p.MainWindowHandle;
                if (target == IntPtr.Zero) continue;
                if (IsIconic(target)) ShowWindow(target, 9 /* RESTORE */);
                SetForegroundWindow(target);
                return;
            }
        }

        // 再生ソフトは起動時の最大化の指定を無視することがあるので、ウィンドウが出てから行う
        public static void ShowMaximized(string path)
        {
            for (int i = 0; i < 50; i++)
            {
                Thread.Sleep(100);
                foreach (Process p in FindProcesses(path))
                {
                    if (p.MainWindowHandle == IntPtr.Zero) continue;
                    ShowWindow(p.MainWindowHandle, 3 /* MAXIMIZE */);
                    SetForegroundWindow(p.MainWindowHandle);
                    return;
                }
            }
        }

        // 「×とじる」ボタンと同じく普通に閉じて、終わるまで少し待つ
        public static void Close(string path)
        {
            foreach (Process p in FindProcesses(path))
                if (p.CloseMainWindow()) p.WaitForExit(5000);
        }

        public static List<Process> FindProcesses(string path)
        {
            string full = Path.GetFullPath(path);
            List<Process> found = new List<Process>();
            foreach (Process p in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(full)))
            {
                try
                {
                    if (string.Equals(p.MainModule.FileName, full, StringComparison.OrdinalIgnoreCase))
                        found.Add(p);
                }
                catch (Exception) { } // 終了した直後などは調べられない
            }
            return found;
        }

        static List<IntPtr> VisibleWindows(int processId)
        {
            List<IntPtr> found = new List<IntPtr>();
            EnumWindows(delegate(IntPtr window, IntPtr parameter)
            {
                uint id;
                GetWindowThreadProcessId(window, out id);
                if (id == (uint)processId && IsWindowVisible(window)) found.Add(window);
                return true;
            }, IntPtr.Zero);
            return found;
        }

        // ウィンドウ名が画面の title と完全に同じものだけ。
        // 普通のタブは後ろにブラウザー名が付くので対象にならない
        static List<IntPtr> FindPages(string processName)
        {
            List<IntPtr> found = new List<IntPtr>();
            EnumWindows(delegate(IntPtr window, IntPtr parameter)
            {
                StringBuilder title = new StringBuilder(64);
                GetWindowText(window, title, title.Capacity);
                if (IsWindowVisible(window) && title.ToString() == PageTitle)
                {
                    uint id;
                    GetWindowThreadProcessId(window, out id);
                    try
                    {
                        if (string.Equals(Process.GetProcessById((int)id).ProcessName, processName, StringComparison.OrdinalIgnoreCase))
                            found.Add(window);
                    }
                    catch (ArgumentException) { } // 調べる前に終了した
                }
                return true;
            }, IntPtr.Zero);
            return found;
        }
    }
}
