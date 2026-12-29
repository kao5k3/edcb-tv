import type { Plugin } from 'vite'

/**
 * EDCB の Web サーバーは .html を Lua スクリプトとして実行するので、
 * ビルドした index.html を「HTML を出力する Lua」に変換する。
 */
export function edcbLuaPage(): Plugin {
  return {
    name: 'edcb-lua-page',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const page = bundle['index.html']
      if (page?.type !== 'asset') this.error('index.html が出力に見つかりません')
      const html = String(page.source)
      if (html.includes(']==]')) this.error('index.html に Lua の区切り ]==] が含まれています')
      page.source = [
        'local html=[==[',
        html + ']==]',
        // styles.css は名前が固定で、静的ファイルは1時間キャッシュされる。
        // 直接編集した内容が F5 ですぐ反映されるように、開くたびに違う URL で読み込む
        "html=html:gsub('styles%.css\"','styles.css?v='..os.time()..'\"')",
        "mg.write('HTTP/1.1 200 OK\\r\\nContent-Type: text/html; charset=utf-8\\r\\nContent-Length: '..#html",
        "  ..'\\r\\nX-Content-Type-Options: nosniff\\r\\nX-Frame-Options: SAMEORIGIN\\r\\nCache-Control: no-cache\\r\\nConnection: close\\r\\n\\r\\n')",
        "if mg.request_info.request_method~='HEAD' then mg.write(html) end",
        '',
      ].join('\n')
    },
  }
}
