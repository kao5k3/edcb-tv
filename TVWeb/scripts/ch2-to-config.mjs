// TVTest のチャンネル設定(.ch2)で有効な局から public/config.json を作る。
// 使い方: npm run channels -- "C:\TVTest\BonDriver_Splitter.ch2"
// 地デジと BS・CS で BonDriver が分かれている場合は、.ch2 を2つ並べて指定する。
import { readFileSync, writeFileSync } from 'node:fs'

const files = process.argv.slice(2)
if (files.length === 0) files.push('C:\\TVTest\\BonDriver_Splitter.ch2')

// TVTest の版や保存のしかたで UTF-16、UTF-8、Shift_JIS があり得る（BOM は TextDecoder が除く）
function read(file) {
  const bytes = readFileSync(file)
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('shift_jis').decode(bytes)
  }
}

const found = files
  .flatMap((file) => read(file).split(/\r?\n/))
  .filter((line) => line && !line.startsWith(';'))
  .map((line) => line.split(','))
  .filter((f) => f[8] === '1')
  .map((f) => ({ name: f[0], remote: +f[3], sid: +f[5], onid: +f[6], tsid: +f[7] }))
// 同じ局が2つの .ch2 にあっても1つにする
const channels = [...new Map(found.map((c) => [`${c.onid}-${c.tsid}-${c.sid}`, c])).values()]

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

if (tabs.length === 0) throw new Error('有効な局が見つかりません: ' + files.join(', '))

const out = new URL('../public/config.json', import.meta.url)
writeFileSync(out, JSON.stringify({ refreshMinutes: 5, library: { root: 'D:\\Videos' }, guide: { days: 8, pixelsPerMinute: 5 }, keyword: { defaultBat: 'シリーズ.bat', genreBat: { 3: 'シリーズ＋副題＋連番.bat', 7: 'シリーズ＋副題＋連番.bat' } }, tabs }, null, 2) + '\n')
console.log(tabs.map((t) => `${t.name}: ${t.channels.length}`).join(', '))
