// TVTest のチャンネル設定(.ch2)で有効な局から public/config.json を作る。
// 使い方: npm run channels -- "C:\TVTest\BonDriver_Splitter.ch2"
import { readFileSync, writeFileSync } from 'node:fs'

const ch2 = process.argv[2] ?? 'C:\\TVTest\\BonDriver_Splitter.ch2'
// TVTest の版や保存のしかたで UTF-16 と UTF-8 の両方があり得る（BOM は TextDecoder が除く）
const bytes = readFileSync(ch2)
const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : 'utf-8'
const channels = new TextDecoder(encoding)
  .decode(bytes)
  .split(/\r?\n/)
  .filter((line) => line && !line.startsWith(';'))
  .map((line) => line.split(','))
  .filter((f) => f[8] === '1')
  .map((f) => ({ name: f[0], remote: +f[3], sid: +f[5], onid: +f[6], tsid: +f[7] }))

const byNumber = (a, b) => a.sid - b.sid
const tabs = [
  { name: '地デジ', match: (c) => c.onid >= 0x7880 && c.onid <= 0x7fe8, sort: (a, b) => a.remote - b.remote || a.sid - b.sid },
  { name: 'BS', match: (c) => c.onid === 4, sort: byNumber },
  { name: 'CS', match: (c) => c.onid === 6 || c.onid === 7, sort: byNumber },
]
  .map(({ name, match, sort }) => ({
    name,
    channels: channels
      .filter(match)
      .sort(sort)
      .map((c) => ({ name: c.name, id: `${c.onid}-${c.tsid}-${c.sid}` })),
  }))
  .filter((tab) => tab.channels.length > 0)

if (tabs.length === 0) throw new Error('有効な局が見つかりません: ' + ch2)

const out = new URL('../public/config.json', import.meta.url)
writeFileSync(out, JSON.stringify({ refreshMinutes: 5, library: { root: 'D:\\Videos' }, guide: { days: 8, pixelsPerMinute: 5 }, keyword: { defaultBat: 'シリーズ.bat', genreBat: { 3: 'シリーズ＋副題＋連番.bat', 7: 'シリーズ＋副題＋連番.bat' } }, tabs }, null, 2) + '\n')
console.log(tabs.map((t) => `${t.name}: ${t.channels.length}`).join(', '))
