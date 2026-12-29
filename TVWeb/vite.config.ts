import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { edcbLuaPage } from './vite-edcb-page.ts'

// 本番は EDCB の HttpPublic/TV/ に置き、API は相対パス ../api/ で呼ぶ。
// 開発時は /TV/ で配信し、/api を録画PCへ中継する。
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    base: command === 'serve' ? '/TV/' : './',
    plugins: [react(), edcbLuaPage()],
    build: { outDir: '../dist/TV', emptyOutDir: true },
    server: {
      proxy: Object.fromEntries(['/api', '/TV/batlist.lua', '/TV/library.lua', '/TV/recdel.lua'].map((path) => [path, env.EDCB_URL || 'http://127.0.0.1:5510'])),
    },
  }
})
