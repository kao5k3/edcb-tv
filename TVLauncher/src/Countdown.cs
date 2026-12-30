using System;
using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;

namespace TVLauncher
{
    // スリープするまでの秒数を、画面いっぱいに出す。
    sealed class Countdown : Form
    {
        // これより長くタイマーが止まっていたら、その間にスリープしたとみなして中止する
        const int GapMs = 5000;

        readonly int seconds;
        readonly bool idle;
        readonly uint inputAtStart = IdleWatch.LastInput();
        readonly Stopwatch elapsed = Stopwatch.StartNew();
        readonly Timer timer = new Timer();
        readonly Label count;
        long previous;

        // 数え終わったら true、中止したら false。idle は無操作のときで、マウスを動かすだけで中止する
        public static bool Run(int seconds, bool idle)
        {
            if (seconds == 0) return true;
            using (Countdown form = new Countdown(seconds, idle)) return form.ShowDialog() == DialogResult.OK;
        }

        Countdown(int seconds, bool idle)
        {
            this.seconds = seconds;
            this.idle = idle;

            Rectangle screen = Screen.FromPoint(Cursor.Position).Bounds;
            int width = screen.Width, height = screen.Height;
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            AutoScaleMode = AutoScaleMode.None;
            Bounds = screen;
            TopMost = true;
            Opacity = 0.92;
            BackColor = Color.FromArgb(20, 26, 34);
            KeyPreview = true;

            AddText(idle ? "操作がないので、パソコンをスリープします\nマウスを動かすとやめます"
                    : "パソコンをスリープします\nマウスの電源を切ってください",
                height / 18, new Rectangle(0, height / 6, width, height / 5));
            count = AddText(seconds.ToString(), height / 4, new Rectangle(0, height * 2 / 5, width, height * 3 / 10));
            Label cancel = AddText("× キャンセル", height / 24,
                new Rectangle((width - height * 2 / 5) / 2, height * 3 / 4, height * 2 / 5, height / 9));
            cancel.BackColor = Color.FromArgb(50, 60, 72);
            cancel.Cursor = Cursors.Hand;

            // ボタンのほか、背景を押しても中止する
            MouseUp += delegate { Cancel(); };
            foreach (Control control in Controls) control.MouseUp += delegate { Cancel(); };
            KeyDown += delegate(object sender, KeyEventArgs e) { if (e.KeyCode == Keys.Escape) Cancel(); };

            timer.Interval = 100;
            timer.Tick += delegate { Tick(); };
            timer.Start();
        }

        Label AddText(string text, int size, Rectangle bounds)
        {
            Label label = new Label();
            label.Text = text;
            label.TextAlign = ContentAlignment.MiddleCenter;
            label.ForeColor = Color.White;
            label.Font = new Font("Yu Gothic UI", size, FontStyle.Bold, GraphicsUnit.Pixel);
            label.Bounds = bounds;
            Controls.Add(label);
            return label;
        }

        void Cancel()
        {
            DialogResult = DialogResult.Cancel;
        }

        void Tick()
        {
            long now = elapsed.ElapsedMilliseconds;
            bool slept = now - previous > GapMs;
            previous = now;
            if (slept || (idle && IdleWatch.LastInput() != inputAtStart))
            {
                Cancel();
                return;
            }
            // 全画面の TVTest や再生ソフトも最前面の指定なので、その手前に出し続ける
            Windows.KeepOnTop(Handle);
            long left = seconds - now / 1000;
            if (left <= 0) DialogResult = DialogResult.OK;
            else count.Text = left.ToString();
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) timer.Dispose();
            base.Dispose(disposing);
        }
    }
}
