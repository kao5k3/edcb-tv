import type { DateInfo, SearchInfo, ServiceKey } from '../api/edcb'
import { serviceId } from '../api/edcb'

export const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

export interface Condition {
  andKey: string
  notWords: string
  noRerun: boolean
  titleOnly: boolean
  regExp: boolean
  services: string[]
  /** '' は指定なし、'3' などは大分類、KEEP_GENRE は登録済みの指定をそのまま使う */
  genre: string
  /** 日曜始まり */
  days: boolean[]
  useTime: boolean
  from: string
  to: string
  /** 除く言葉が正規表現の部品のとき（登録済みの内容を読み込んだ場合）は、そのまま使う */
  notRaw?: boolean
  /** 画面で表せない曜日・時間帯の指定を、そのまま使う */
  keepDates?: boolean
}

/** ジャンルの大分類。値は ARIB の番号 */
export const GENRES: [string, string][] = [
  ['0', 'ニュース・報道'], ['1', 'スポーツ'], ['2', '情報・ワイドショー'], ['3', 'ドラマ'], ['4', '音楽'], ['5', 'バラエティ'],
  ['6', '映画'], ['7', 'アニメ・特撮'], ['8', 'ドキュメンタリー・教養'], ['9', '劇場・公演'], ['10', '趣味・教育'], ['11', '福祉'],
  ['15', 'その他'],
]

/** 画面で表せないジャンル指定（複数、中分類、除外など） */
export const KEEP_GENRE = 'keep'

/** 大分類1つ（中分類はすべて）の指定なら画面で表せる */
function readGenre(s: SearchInfo): string {
  if (s.contentList.length === 0) return ''
  const nibble = s.contentList[0].content_nibble
  const major = String(nibble >> 8)
  const simple = s.contentList.length === 1 && !s.notContetFlag && (nibble & 0xff) === 0xff && GENRES.some(([value]) => value === major)
  return simple ? major : KEEP_GENRE
}

/** 検索と登録ができる条件か。できないときは理由 */
export function conditionError(c: Condition, original?: string): string | undefined {
  // 登録済みで、もともと短いキーワードは変更できるようにする
  if (c.andKey.trim().length < 2 && !(original !== undefined && c.andKey === original)) return 'キーワードを2文字以上入れてください。'
  if (c.regExp) {
    try {
      new RegExp(c.andKey)
    } catch {
      return '正規表現の書き方が正しくありません。'
    }
  }
  if (c.services.length === 0) return '放送局を1つ以上選んでください。'
  if (!c.days.some(Boolean)) return '曜日を1つ以上選んでください。'
  if (c.useTime && (!c.from || !c.to)) return '時間帯を入れてください。'
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** EDCB の除外キーワード。正規表現のときは全体が1つの式になる */
export function notKey(words: string, noRerun: boolean, regExp: boolean, raw = false): string {
  const list = words.split(/\s+/).filter(Boolean)
  if (!regExp) return (noRerun ? ['[再]', ...list] : list).join(' ')
  const parts = raw ? list : list.map(escapeRegExp)
  if (noRerun) parts.unshift('\\[再\\]')
  return parts.length === 0 ? '' : `(${parts.join('|')})`
}

/** EDCB の曜日と時間帯の指定。番組の開始時刻で判定される。指定がなければ空 */
export function dateList(days: boolean[], useTime: boolean, from: string, to: string): string {
  if (!useTime && days.every(Boolean)) return ''
  const [start, end] = useTime ? [from, to] : ['0:00', '23:59']
  const minutes = (t: string) => t.split(':').reduce((h, m) => h * 60 + Number(m), 0)
  // 終わりが始まりより前なら、翌日にかかる
  const next = minutes(end) <= minutes(start) ? 1 : 0
  return days
    .map((on, d) => (on ? `${WEEKDAYS[d]}-${start}-${WEEKDAYS[(d + next) % 7]}-${end}` : ''))
    .filter(Boolean)
    .join(',')
}

/** 一番外側の | で分ける（括弧や [ ] の中の | では分けない） */
export function splitAlternatives(pattern: string): string[] {
  const scan = (s: string) => {
    const parts: string[] = []
    let depth = 0, inClass = false, start = 0, outer = s.startsWith('(') && !s.startsWith('(?')
    for (let i = 0; i < s.length; i++) {
      const c = s[i]
      if (c === '\\') i++
      else if (inClass) inClass = c !== ']'
      else if (c === '[') inClass = true
      else if (c === '(') depth++
      else if (c === ')') {
        depth--
        if (depth === 0 && i < s.length - 1) outer = false
      } else if (c === '|' && depth === 0) {
        parts.push(s.slice(start, i))
        start = i + 1
      }
    }
    parts.push(s.slice(start))
    return { parts, outer: outer && s.endsWith(')') }
  }
  if (!pattern) return []
  const whole = scan(pattern)
  return whole.outer && whole.parts.length === 1 ? scan(pattern.slice(1, -1)).parts : whole.parts
}

const clock = (hour: number, min: number) => `${hour}:${String(min).padStart(2, '0')}`

/** 曜日ごとに同じ時間帯なら画面で表せる。表せないときは undefined */
export function readDates(list: DateInfo[], exclude: boolean) {
  const all = { days: WEEKDAYS.map(() => true), useTime: false, from: '19:00', to: '21:00' }
  if (list.length === 0) return all
  if (exclude) return undefined
  const [first] = list
  const start = clock(first.startHour, first.startMin), end = clock(first.endHour, first.endMin)
  const span = (d: DateInfo) => (d.endDayOfWeek - d.startDayOfWeek + 7) % 7
  const next = first.endHour * 60 + first.endMin <= first.startHour * 60 + first.startMin ? 1 : 0
  const same = list.every((d) => clock(d.startHour, d.startMin) === start && clock(d.endHour, d.endMin) === end && span(d) === next)
  if (!same || new Set(list.map((d) => d.startDayOfWeek)).size !== list.length) return undefined
  const days = WEEKDAYS.map((_, i) => list.some((d) => d.startDayOfWeek === i))
  const useTime = !(start === '0:00' && end === '23:59')
  const pad = (t: string) => t.padStart(5, '0')
  return { days, useTime, from: useTime ? pad(start) : all.from, to: useTime ? pad(end) : all.to }
}

/** 登録済みの内容を画面の条件にする */
export function readCondition(s: SearchInfo): Condition {
  const words = s.regExpFlag ? splitAlternatives(s.notKey) : s.notKey.split(/\s+/).filter(Boolean)
  const rerun = s.regExpFlag ? '\\[再\\]' : '[再]'
  const dates = readDates(s.dateList, s.notDateFlag)
  return {
    andKey: s.andKey,
    notWords: words.filter((w) => w !== rerun).join(' '),
    noRerun: words.includes(rerun),
    titleOnly: s.titleOnlyFlag,
    regExp: s.regExpFlag,
    services: s.serviceList.map(serviceId),
    genre: readGenre(s),
    ...(dates ?? readDates([], false)!),
    notRaw: s.regExpFlag,
    keepDates: !dates,
  }
}

/**
 * 条件 c が、登録済み s と同じ予約になるか。
 * 見るのはキーワード、正規表現、ジャンル、放送局、曜日・時間帯だけ（NGワードなどが違っても同じとみなす）
 */
export function sameKeyword(c: Condition, s: SearchInfo): boolean {
  const key = (v: Condition) => JSON.stringify([
    v.andKey.trim(), v.regExp, v.genre, [...v.services].sort(), dateList(v.days, v.useTime, v.from, v.to),
  ])
  const before = readCondition(s)
  // 画面で表せない曜日・時間帯の指定は、新しく入れる条件と同じにならない
  return !before.keepDates && key(before) === key(c)
}

/** SearchEvent と SetAutoAdd に共通の検索条件。base は変更前の登録内容 */
export function searchParams(c: Condition, base?: SearchInfo): URLSearchParams {
  const before = base && readCondition(base)
  const unchanged = (...keys: (keyof Condition)[]) =>
    !!before && keys.every((k) => JSON.stringify(before[k]) === JSON.stringify(c[k]))
  // 触っていない項目は、元の書き方のまま送る
  const keepDates = c.keepDates || unchanged('days', 'useTime', 'from', 'to', 'keepDates')
  const p = new URLSearchParams({
    andKey: unchanged('andKey') ? c.andKey : c.andKey.trim(),
    notKey: unchanged('notWords', 'noRerun', 'regExp') ? base!.notKey : notKey(c.notWords, c.noRerun, c.regExp, c.notRaw),
    dateList: keepDates && base
      ? base.dateList
          .map((d) => `${WEEKDAYS[d.startDayOfWeek]}-${clock(d.startHour, d.startMin)}-${WEEKDAYS[d.endDayOfWeek]}-${clock(d.endHour, d.endMin)}`)
          .join(',')
      : dateList(c.days, c.useTime, c.from, c.to),
    freeCAFlag: String(base?.freeCAFlag ?? 0),
    chkRecDay: String(base?.chkRecDay ?? 6),
    chkDurationMin: String(base?.chkDurationMin ?? 0),
    chkDurationMax: String(base?.chkDurationMax ?? 0),
  })
  const flag = (name: string, on?: boolean) => on && p.set(name, '1')
  flag('regExpFlag', c.regExp)
  flag('titleOnlyFlag', c.titleOnly)
  flag('aimaiFlag', base?.aimaiFlag)
  flag('caseFlag', base?.caseFlag)
  const keepGenre = c.genre === KEEP_GENRE || unchanged('genre')
  flag('notContetFlag', keepGenre && base?.notContetFlag)
  flag('notDateFlag', keepDates && base?.notDateFlag)
  flag('chkRecEnd', base?.chkRecEnd)
  flag('chkRecNoService', base?.chkRecNoService)
  if (base?.note) p.set('note', base.note)
  if (!keepGenre && c.genre) p.append('contentList', String(Number(c.genre) * 256 + 0xff))
  for (const g of (keepGenre && base?.contentList) || []) {
    // 拡張ジャンルは user_nibble に中身があるので、EDCB の画面と同じ値にして送る
    const extended = g.content_nibble === 0x0e00 ? 0x6000 : g.content_nibble === 0x0e01 ? 0x7000 : 0
    p.append('contentList', String(extended ? extended + (g.user_nibble ?? 0) : g.content_nibble))
  }
  for (const id of c.services) p.append('serviceList', id)
  return p
}

/** 番組名から、次の回にはない記号や話数を除く */
export function keywordFromTitle(title: string): string {
  const cleaned = title
    .replace(/\[[^\]]*\]|［[^］]*］|【[^】]*】|<[^>]*>|＜[^＞]*＞/g, ' ')
    .replace(/[▽▼].*$/, ' ')
    .replace(/[#＃♯][0-9０-９]+|第[0-9０-９一二三四五六七八九十]+[話回夜章]|最終[話回]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned || title.trim()
}

export const batName = (path: string) => path.slice(path.lastIndexOf('\\') + 1)

export interface KeywordConfig {
  defaultBat: string
  /** ジャンルの大分類（3=ドラマ、7=アニメ）ごとの初期値 */
  genreBat: Record<string, string>
}

/** 対象の半分以上がそのバッチのジャンルなら、それを初期値にする */
export function defaultBat(genres: (number | undefined)[], config: KeywordConfig): string {
  const count = new Map<string, number>()
  for (const g of genres) {
    const bat = g === undefined ? undefined : config.genreBat[String(g)]
    if (bat) count.set(bat, (count.get(bat) ?? 0) + 1)
  }
  const [bat, n] = [...count].sort((a, b) => b[1] - a[1])[0] ?? ['', 0]
  return n * 2 >= genres.length && n > 0 ? bat : config.defaultBat
}

/** 番組表の番組から、条件を入れた状態のキーワード予約画面を開くリンク */
export function keywordHref(p: ServiceKey & { title: string; start: number; genre?: number }): string {
  const time = (ms: number) => {
    const d = new Date(ms + 9 * 3600000)
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
  }
  const q = new URLSearchParams({
    key: keywordFromTitle(p.title),
    service: serviceId(p),
    day: String(new Date(p.start + 9 * 3600000).getUTCDay()),
    from: time(p.start - 30 * 60000),
    to: time(p.start + 30 * 60000),
  })
  if (p.genre !== undefined) q.set('genre', String(p.genre))
  return `#keyword?${q}`
}
