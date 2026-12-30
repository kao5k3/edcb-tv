using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

namespace TVLauncher
{
    // TVTest の手前に出す「番組表」、「−」「＋」（チャンネル切り替え）、「戻る」、「とじる」ボタン。
    // 再生ソフトでは、全画面のときに「とじる」を出す。MPC-BE なら、その左に前後へ移動するボタンも出す。
    // マウスが右上の近くに入ると出て、そこから出るか、しばらく止めると消える。相手が終了したら自分も終了する。
    sealed class CloseButton : Form
    {
        const int StartupGraceMs = 20000;
        const int GoneGraceMs = 3000;

        [StructLayout(LayoutKind.Sequential)]
        struct Rect { public int Left, Top, Right, Bottom; }

        [StructLayout(LayoutKind.Sequential)]
        struct GuiThreadInfo
        {
            public int Size, Flags;
            public IntPtr Active, Focus, Capture, MenuOwner, MoveSize, Caret;
            public Rect CaretRect;
        }

        [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint threadId, ref GuiThreadInfo info);
        [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point point);
        [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr window, uint flags);
        [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
        [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Rect rect);
        [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int cx, int cy, uint flags);
        [DllImport("user32.dll")] static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
        [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();

        readonly string targetPath;
        readonly int hideAfterMs;
        readonly int showDistance;
        int travel; // ボタンが消えている間に、右上の近くで動かした距離
        bool wasInCorner = true; // 前回、マウスが右上の近くにあったか
        readonly Timer timer = new Timer();
        // 「とじる」の左に並べるボタン。Tag は幅（画面の高さに対する割合の分母）
        readonly List<Label> leftButtons = new List<Label>();
        readonly Label closeButton;
        IntPtr target; // ボタンを重ねているウィンドウ
        readonly bool fullscreenOnly;
        readonly Stopwatch sinceMove = new Stopwatch();
        readonly Stopwatch sinceSeen = Stopwatch.StartNew();
        Point lastCursor = Cursor.Position;
        bool seen;

        public CloseButton(string targetPath, int showDistance, int hideAfterMs, Action openNow, Action openGuide,
            bool withChannelButtons, bool fullscreenOnly, bool withSkipButtons)
        {
            this.fullscreenOnly = fullscreenOnly;
            this.showDistance = showDistance;
            this.hideAfterMs = hideAfterMs;
            this.targetPath = Path.GetFullPath(targetPath);
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            AutoScaleMode = AutoScaleMode.None;

            Color gray = Color.FromArgb(50, 60, 72);
            if (openGuide != null) AddPageButton("番組表", gray, openGuide);
            if (withChannelButtons)
            {
                AddLeftButton("−", gray, 9, delegate { SendKey(0x25 /* 左 */, 0x4B); });
                AddLeftButton("＋", gray, 9, delegate { SendKey(0x27 /* 右 */, 0x4D); });
            }
            if (withSkipButtons)
            {
                // MPC-BE の移動と同じ操作を送る。戻しは「中くらいに移動」、送りは「大きく移動」
                int back = SkipSeconds("JumpDistM", 5), forward = SkipSeconds("JumpDistL", 20);
                AddLeftButton("−" + back + "秒", gray, 6, delegate { SendCommand(901 /* 後ろへ */); });
                AddLeftButton("＋" + forward + "秒", gray, 6, delegate { SendCommand(904 /* 前へ */); });
            }
            // 「戻る」の行き先は、画面の「放送中」
            if (openNow != null) AddPageButton("戻る", gray, openNow);
            closeButton = AddButton("× とじる", Color.FromArgb(196, 43, 28), CloseTarget);

            timer.Interval = 100;
            timer.Tick += delegate { Watch(); };
        }

        Label AddButton(string text, Color color, Action click)
        {
            Label button = new Label();
            button.Text = text;
            button.TextAlign = ContentAlignment.MiddleCenter;
            button.ForeColor = Color.White;
            button.BackColor = color;
            button.Cursor = Cursors.Hand;
            // Click だと連打の2回目がダブルクリック扱いになって抜ける
            button.MouseUp += delegate(object sender, MouseEventArgs e)
            {
                if (e.Button == MouseButtons.Left) click();
            };
            Controls.Add(button);
            return button;
        }

        void AddLeftButton(string text, Color color, int divisor, Action click)
        {
            Label button = AddButton(text, color, click);
            button.Tag = divisor;
            leftButtons.Add(button);
        }

        // TVTest は終了せず、「テレビ」の画面を手前に出すボタン
        void AddPageButton(string text, Color color, Action open)
        {
            AddLeftButton(text, color, 6, delegate
            {
                Hide();
                sinceMove.Reset();
                open();
            });
        }

        // TVTest の左右キーと同じ操作を送る
        void SendKey(int key, int scanCode)
        {
            long down = 1 | ((long)scanCode << 16) | (1L << 24);
            PostMessage(target, 0x0100 /* KEYDOWN */, new IntPtr(key), new IntPtr(down));
            PostMessage(target, 0x0101 /* KEYUP */, new IntPtr(key), new IntPtr(down | 0xC0000000L));
        }

        void SendCommand(int command)
        {
            PostMessage(target, 0x0111 /* COMMAND */, new IntPtr(command), IntPtr.Zero);
        }

        // ボタンに書く秒数。MPC-BE の移動量の設定（ミリ秒）で、読めなければ標準の秒数
        static int SkipSeconds(string name, int standard)
        {
            object value = Registry.GetValue(@"HKEY_CURRENT_USER\Software\MPC-BE\Settings", name, null);
            return value is int ? (int)value / 1000 : standard;
        }

        // Form は作った直後には表示せず、タイマーだけを動かす
        public void Start()
        {
            timer.Start();
        }

        // 相手のウィンドウからフォーカスを奪わない
        protected override bool ShowWithoutActivation { get { return true; } }

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams p = base.CreateParams;
                p.ExStyle |= 0x08000000 /* NOACTIVATE */ | 0x00000080 /* TOOLWINDOW */ | 0x00000008 /* TOPMOST */;
                return p;
            }
        }

        List<Process> FindTarget()
        {
            return Windows.FindProcesses(targetPath);
        }

        void Watch()
        {
            List<Process> found = FindTarget();
            if (found.Count == 0)
            {
                Hide();
                if (sinceSeen.ElapsedMilliseconds > (seen ? GoneGraceMs : StartupGraceMs)) Application.ExitThread();
                return;
            }
            seen = true;
            sinceSeen.Restart();

            Point cursor = Cursor.Position;
            int distance = Math.Abs(cursor.X - lastCursor.X) + Math.Abs(cursor.Y - lastCursor.Y);
            bool inCorner = NearTopRight(cursor);
            if (Visible)
            {
                // 右上の近くから出たら消す
                if (!inCorner && !NearButtons(cursor))
                {
                    Hide();
                    sinceMove.Reset();
                }
                else if (distance > 0) sinceMove.Restart();
                travel = 0;
            }
            else if (!inCorner)
            {
                travel = 0;
                sinceMove.Reset();
            }
            else
            {
                if (distance > 4) travel += distance; // ごく小さい揺れは数えない
                // 右上の近くに入ったら出す。その中で消えた後は、showDistance 動かしたら出す
                if ((distance > 0 && !wasInCorner) || (travel > 0 && travel >= showDistance))
                {
                    sinceMove.Restart();
                    travel = 0;
                }
            }
            wasInCorner = inCorner;
            lastCursor = cursor;
            bool active = sinceMove.IsRunning
                && (sinceMove.ElapsedMilliseconds <= hideAfterMs || (Visible && Bounds.Contains(cursor)));

            // ボタンの上にいる間は、そのまま出しておく
            if (active && Visible && Bounds.Contains(cursor)) return;

            // マウスが相手のウィンドウの上にあるときだけ出す（前面かどうかは起動のしかたで変わる）
            IntPtr window = GetAncestor(WindowFromPoint(cursor), 2 /* GA_ROOT */);
            uint pid;
            uint thread = GetWindowThreadProcessId(window, out pid);
            Rect r;
            // メニュー（右クリックや下のバーから出すもの）を開いている間は、重なるので出さない
            if (!active || !found.Exists(delegate(Process p) { return p.Id == (int)pid; }) || InMenu(thread)
                || !GetWindowRect(window, out r))
            {
                Hide();
                return;
            }

            Rectangle screen = Screen.FromHandle(window).Bounds;
            // ウィンドウ表示のときは、そのウィンドウの「×」で閉じられる
            if (fullscreenOnly && (r.Right - r.Left < screen.Width || r.Bottom - r.Top < screen.Height)) { Hide(); return; }
            // 小さなダイアログなどには重ねない
            if (r.Right - r.Left < screen.Width / 3) { Hide(); return; }
            target = window;
            Place(Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom), screen);
        }

        static bool InMenu(uint threadId)
        {
            GuiThreadInfo info = new GuiThreadInfo();
            info.Size = Marshal.SizeOf(typeof(GuiThreadInfo));
            return GetGUIThreadInfo(threadId, ref info) && (info.Flags & 0x4 /* INMENUMODE */) != 0;
        }

        // マウスの下のウィンドウの右上（ボタンが出る側）の近く。画面の横 1/2、縦 1/4 の範囲
        static bool NearTopRight(Point cursor)
        {
            Rect r;
            if (!GetWindowRect(GetAncestor(WindowFromPoint(cursor), 2 /* GA_ROOT */), out r)) return false;
            Rectangle screen = Screen.FromPoint(cursor).Bounds;
            Rectangle area = Rectangle.Intersect(Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom), screen);
            return cursor.X >= area.Right - screen.Width / 2 && cursor.Y <= area.Top + screen.Height / 4;
        }

        // 出ているボタンの周り。ボタンの列が右上の近くの範囲からはみ出す場合があるので、ここにいる間も消さない
        bool NearButtons(Point cursor)
        {
            int margin = Screen.FromPoint(cursor).Bounds.Height / 18;
            return cursor.X >= Left - margin && cursor.Y <= Bottom + margin;
        }

        // ウィンドウの右上。上端は TVTest のタイトルバーが出るので少し下げる
        void Place(Rectangle window, Rectangle screen)
        {
            Rectangle area = Rectangle.Intersect(window, screen);
            int height = screen.Height / 12, margin = screen.Height / 18;
            int closeWidth = screen.Height / 5, gap = screen.Height / 72;
            int width = closeWidth;
            foreach (Label button in leftButtons) width += screen.Height / (int)button.Tag + gap;
            Size size = new Size(width, height);
            Point location = new Point(area.Right - width - margin, area.Top + margin);
            if (closeButton.Height != height || Width != width) Arrange(size, screen.Height, gap, closeWidth);
            Location = location;
            if (!Visible) Show();
            SetWindowPos(Handle, new IntPtr(-1) /* TOPMOST */, 0, 0, 0, 0, 0x0013 /* NOSIZE|NOMOVE|NOACTIVATE */);
        }

        void Arrange(Size size, int screenHeight, int gap, int closeWidth)
        {
            Size = size;
            Font font = new Font("Yu Gothic UI", size.Height * 0.4f, FontStyle.Bold, GraphicsUnit.Pixel);
            Region region = new Region(Rectangle.Empty);
            int x = 0;
            foreach (Label button in leftButtons)
            {
                int buttonWidth = screenHeight / (int)button.Tag;
                button.Bounds = new Rectangle(x, 0, buttonWidth, size.Height);
                x += buttonWidth + gap;
            }
            closeButton.Bounds = new Rectangle(x, 0, closeWidth, size.Height);
            foreach (Control button in Controls)
            {
                button.Font = font;
                region.Union(button.Bounds);
            }
            Region = region; // ボタンの間は透かす
        }

        void CloseTarget()
        {
            Hide();
            sinceMove.Reset();
            foreach (Process p in FindTarget()) p.CloseMainWindow();
        }
    }
}
