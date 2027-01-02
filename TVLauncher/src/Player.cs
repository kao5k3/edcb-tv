using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Text;
using System.Web.Script.Serialization;

namespace TVLauncher
{
    static class Player
    {
        // 録画結果の番号から再生する
        public static void Play(Dictionary<string, string> config, int id)
        {
            string player = FindPlayer(config);
            string recorded = GetRecordedPath(Program.Get(config, "StartUrl"), id);
            string path = RecordedPath.Map(recorded,
                Program.Get(config, "RecordedPathFrom"), Program.Get(config, "RecordedPathTo"));
            if (path == null)
                throw new InvalidDataException("録画ファイルの場所が、config.ini の RecordedPathFrom の外にあります。\n" + recorded);
            Start(config, player, RecordedPath.PreferExisting(path));
        }

        // ライブラリで選んだファイルを再生する
        public static void PlayFile(Dictionary<string, string> config, string relative)
        {
            string player = FindPlayer(config);
            string path = FileRequest.Resolve(relative, Program.Get(config, "RecordedPathTo"));
            if (path == null)
                throw new InvalidDataException("このファイルは再生できません。\n" + relative);
            Start(config, player, path);
        }

        static string FindPlayer(Dictionary<string, string> config)
        {
            string player = Program.Get(config, "PlayerPath");
            if (!File.Exists(player))
                throw new FileNotFoundException("再生ソフトがありません。config.ini の PlayerPath を確認してください。\n" + player);
            return player;
        }

        static void Start(Dictionary<string, string> config, string player, string path)
        {
            if (!File.Exists(path))
                throw new FileNotFoundException("録画ファイルが見つかりません。移動か削除されたか、録画PCにつながっていません。\n" + path);

            string options;
            config.TryGetValue("PlayerOptions", out options);
            ProcessStartInfo info = new ProcessStartInfo(player);
            info.Arguments = string.Format("\"{0}\" {1}", path, options).TrimEnd();
            info.WorkingDirectory = Path.GetDirectoryName(player);
            // 音が重ならないように、視聴中の TVTest は閉じる。再生できないときは閉じない
            Windows.Close(Program.Get(config, "TVTestPath"));
            Process.Start(info);
            // 全画面の指定があるときは、そのままにする
            if (options == null || options.IndexOf("fullscreen", StringComparison.OrdinalIgnoreCase) < 0)
                Windows.ShowMaximized(player);
        }

        // リンクには番号しかないので、ファイルの場所は録画PCに問い合わせる
        static string GetRecordedPath(string startUrl, int id)
        {
            // TLS 1.2 を使う（古い .NET Framework の既定では使われないことがある）
            ServicePointManager.SecurityProtocol |= (SecurityProtocolType)3072;
            Uri api = new Uri(new Uri(startUrl), "../api/EnumRecInfo?json=1&id=" + id);
            using (WebClient client = new WebClient())
            {
                client.Encoding = Encoding.UTF8;
                Dictionary<string, object> info =
                    new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(client.DownloadString(api));
                object value;
                string path = info.TryGetValue("recFilePath", out value) ? value as string : null;
                if (string.IsNullOrEmpty(path))
                    throw new InvalidDataException("録画ファイルの情報がありません。");
                return path;
            }
        }
    }
}
