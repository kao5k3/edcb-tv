using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text.RegularExpressions;

namespace TVLauncher
{
    // tvlauncher://live/<nid>/<tsid>/<sid> だけを受け付ける。
    // どの Web ページからも呼べるリンクなので、形が少しでも違えば何もしない。
    public sealed class LiveRequest
    {
        static readonly Regex Pattern = new Regex(
            @"\Atvlauncher://live/([0-9]{1,5})/([0-9]{1,5})/([0-9]{1,5})/?\z");

        public readonly int Nid, Tsid, Sid;

        LiveRequest(int nid, int tsid, int sid)
        {
            Nid = nid;
            Tsid = tsid;
            Sid = sid;
        }

        public static LiveRequest Parse(string url)
        {
            Match m = Pattern.Match(url ?? "");
            if (!m.Success) return null;
            int[] n = new int[3];
            for (int i = 0; i < 3; i++)
            {
                n[i] = int.Parse(m.Groups[i + 1].Value, CultureInfo.InvariantCulture);
                if (n[i] > 65535) return null;
            }
            return new LiveRequest(n[0], n[1], n[2]);
        }
    }

    // config.ini の BonDriver から、局に使うものを選ぶ。
    // 1つならすべての局に使い、2つならカンマ区切りで「地デジ,BS・CS」の順。
    public static class BonDriver
    {
        public static string Choose(string setting, int nid)
        {
            List<string> drivers = new List<string>();
            foreach (string part in (setting ?? "").Split(','))
            {
                string s = part.Trim().Trim('"');
                if (s.Length > 0) drivers.Add(s);
            }
            if (drivers.Count == 0 || drivers.Count > 2)
                throw new FormatException("config.ini の BonDriver は、1つか2つ（地デジ,BS・CS）で指定してください。");
            bool terrestrial = nid >= 0x7880 && nid <= 0x7FE8;
            return drivers.Count == 1 || terrestrial ? drivers[0] : drivers[1];
        }
    }

    // tvlauncher://play/<録画結果の番号>。ファイルの場所はリンクから受け取らない。
    public static class PlayRequest
    {
        static readonly Regex Pattern = new Regex(@"\Atvlauncher://play/([0-9]{1,9})/?\z");

        public static int? Parse(string url)
        {
            Match m = Pattern.Match(url ?? "");
            if (!m.Success) return null;
            return int.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture);
        }
    }

    // tvlauncher://home。デスクトップのアイコンから「テレビ」の画面を開く。
    public static class HomeRequest
    {
        static readonly Regex Pattern = new Regex(@"\Atvlauncher://home/?\z");

        public static bool Matches(string url)
        {
            return Pattern.IsMatch(url ?? "");
        }
    }

    // tvlauncher://sleep。テレビ関係のアプリを閉じて、この PC をスリープする。
    public static class SleepRequest
    {
        static readonly Regex Pattern = new Regex(@"\Atvlauncher://sleep/?\z");

        public static bool Matches(string url)
        {
            return Pattern.IsMatch(url ?? "");
        }
    }

    // tvlauncher://file/<動画フォルダからの相対パス>。ライブラリ画面から呼ぶ。
    public static class FileRequest
    {
        static readonly Regex Pattern = new Regex(@"\Atvlauncher://file/([A-Za-z0-9\-_.!~*'()%]+)\z");

        public static string Parse(string url)
        {
            Match m = Pattern.Match(url ?? "");
            return m.Success ? Uri.UnescapeDataString(m.Groups[1].Value) : null;
        }

        // root の中の動画のパスにする。外に出る指定や、動画でないものは null。区切りは /
        public static string Resolve(string relative, string root)
        {
            if (relative == null || root == null) return null;
            root = root.TrimEnd('\\');
            if (root.Length == 0) return null;
            foreach (string part in relative.Split('/'))
            {
                if (part.Length == 0 || part == "." || part == "..") return null;
                if (part.IndexOfAny(new char[] { '\\', ':', '*', '?', '"', '<', '>', '|' }) >= 0) return null;
                foreach (char c in part) if (char.IsControl(c)) return null;
            }
            if (!Regex.IsMatch(relative, @"\.(ts|mp4|mpg)\z", RegexOptions.IgnoreCase)) return null;
            return root + "\\" + relative.Replace('/', '\\');
        }
    }

    public static class RecordedPath
    {
        // 録画PC上のパスを、このPCから見える共有フォルダのパスに置き換える。
        // 録画フォルダの外と、動画でないファイルは null。
        public static string Map(string path, string from, string to)
        {
            if (path == null || from == null || to == null) return null;
            from = from.TrimEnd('\\');
            to = to.TrimEnd('\\');
            if (from.Length == 0 || to.Length == 0) return null;
            if (!path.StartsWith(from + "\\", StringComparison.OrdinalIgnoreCase)) return null;
            string rest = path.Substring(from.Length);
            foreach (string part in rest.Split('\\', '/'))
                if (part == "..") return null;
            if (rest.IndexOf('"') >= 0) return null;
            if (!Regex.IsMatch(rest, @"\.(ts|m2ts|mp4|mkv)\z", RegexOptions.IgnoreCase)) return null;
            return to + rest;
        }

        // .ts がなく、同じ場所に同じ名前の .mp4 があれば、そちらにする
        public static string PreferExisting(string path)
        {
            if (!path.EndsWith(".ts", StringComparison.OrdinalIgnoreCase) || File.Exists(path)) return path;
            string mp4 = path.Substring(0, path.Length - 3) + ".mp4";
            return File.Exists(mp4) ? mp4 : path;
        }
    }
}
