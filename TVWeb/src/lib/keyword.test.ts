import { describe, expect, it } from 'vitest'
import { recSettingParams, type RecSetting, type SearchInfo } from '../api/edcb'
import { conditionError, dateList, defaultBat, keywordFromTitle, keywordHref, notKey, readCondition, sameKeyword, searchParams, splitAlternatives, type Condition } from './keyword'

const base: Condition = {
  andKey: 'ブラタモリ', notWords: '', noRerun: true, titleOnly: true, regExp: false, services: ['1-2-3', '4-5-6'], genre: '',
  days: [true, true, true, true, true, true, true], useTime: false, from: '19:00', to: '21:00',
}

const info: SearchInfo = {
  andKey: '.*', notKey: '(\\[再\\]|ナビ|a(b|c))', disableFlag: false, caseFlag: false, regExpFlag: true, titleOnlyFlag: true,
  aimaiFlag: false, notContetFlag: false, notDateFlag: false, freeCAFlag: 0, chkRecEnd: true, chkRecDay: 6, chkRecNoService: false,
  chkDurationMin: 0, chkDurationMax: 0, contentList: [{ content_nibble: 1023 }], serviceList: [{ onid: 1, tsid: 2, sid: 3 }],
  dateList: [0, 1].map((d) => ({ startDayOfWeek: d, startHour: 20, startMin: 0, endDayOfWeek: d + 1, endHour: 3, endMin: 0 })),
}

describe('登録済みの内容', () => {
  it('何も変えなければ、元の指定のまま送る', () => {
    const p = searchParams(readCondition(info), info)
    expect(p.get('andKey')).toBe('.*')
    expect(p.get('notKey')).toBe(info.notKey)
    expect(p.get('dateList')).toBe('日-20:00-月-3:00,月-20:00-火-3:00')
    expect(p.getAll('contentList')).toEqual(['1023'])
    expect([p.get('chkRecEnd'), p.get('regExpFlag'), p.get('serviceList')]).toEqual(['1', '1', '1-2-3'])
  })
  it('除く言葉を変えても、式の部品は壊さない', () => {
    const c = readCondition(info)
    expect([c.noRerun, c.notWords]).toEqual([true, 'ナビ a(b|c)'])
    expect(searchParams({ ...c, noRerun: false }, info).get('notKey')).toBe('(ナビ|a(b|c))')
  })
  it('ジャンル', () => {
    const c = readCondition(info)
    expect(c.genre).toBe('3')
    expect(searchParams({ ...c, genre: '6' }, info).getAll('contentList')).toEqual(['1791'])
    expect(searchParams({ ...c, genre: '' }, info).getAll('contentList')).toEqual([])
    expect(searchParams({ ...base, genre: '7' }).getAll('contentList')).toEqual(['2047'])
  })
  it('画面で表せないジャンル指定は、選び直すまで残す', () => {
    const not = { ...info, notContetFlag: true, contentList: [{ content_nibble: 1023 }, { content_nibble: 0x0600 }] }
    const c = readCondition(not)
    expect(c.genre).toBe('keep')
    const kept = searchParams(c, not)
    expect([kept.getAll('contentList'), kept.get('notContetFlag')]).toEqual([['1023', '1536'], '1'])
    const changed = searchParams({ ...c, genre: '6' }, not)
    expect([changed.getAll('contentList'), changed.get('notContetFlag')]).toEqual([['1791'], null])
  })
  it('分け方', () => {
    expect(splitAlternatives('(#2\\d+|#3[0-5]\\d)')).toEqual(['#2\\d+', '#3[0-5]\\d'])
    expect(splitAlternatives('(a)|(b)')).toEqual(['(a)', '(b)'])
    expect(splitAlternatives('\\[再\\]')).toEqual(['\\[再\\]'])
  })
  it('画面で表せない曜日指定は残す', () => {
    const odd = { ...info, dateList: [info.dateList[0], { ...info.dateList[1], startHour: 19 }] }
    const c = readCondition(odd)
    expect(c.keepDates).toBe(true)
    expect(searchParams({ ...c, noRerun: false }, odd).get('dateList')).toBe('日-20:00-月-3:00,月-19:00-火-3:00')
    expect(searchParams({ ...c, keepDates: false }, odd).get('dateList')).toBe('')
  })
})

describe('同じ予約かどうか', () => {
  // 月曜と火曜の 9:00〜10:00、ドラマ
  const saved: SearchInfo = {
    ...info, andKey: 'ブラタモリ', notKey: '[再]', regExpFlag: false, serviceList: [{ onid: 4, tsid: 5, sid: 6 }, { onid: 1, tsid: 2, sid: 3 }],
    dateList: [2, 1].map((d) => ({ startDayOfWeek: d, startHour: 9, startMin: 0, endDayOfWeek: d, endHour: 10, endMin: 0 })),
  }
  const same: Condition = {
    ...base, andKey: ' ブラタモリ ', genre: '3', days: base.days.map((_, i) => i === 1 || i === 2),
    useTime: true, from: '09:00', to: '10:00',
  }
  it('キーワード、正規表現、ジャンル、放送局、曜日・時間帯がすべて同じ', () => {
    expect(sameKeyword(same, saved)).toBe(true)
    expect(sameKeyword({ ...same, notWords: 'ナビ', noRerun: false, titleOnly: false }, saved)).toBe(true)
  })
  it('どれかが違えば別の予約', () => {
    const others: Partial<Condition>[] = [
      { andKey: 'タモリ' }, { regExp: true }, { genre: '5' }, { genre: '' }, { services: ['1-2-3'] },
      { days: base.days }, { from: '09:30' }, { useTime: false },
    ]
    for (const other of others) expect(sameKeyword({ ...same, ...other }, saved)).toBe(false)
  })
  it('画面で表せない指定は、指定なしとは別', () => {
    const any = { ...same, genre: '', days: base.days, useTime: false }
    const plain = { ...saved, contentList: [], dateList: [] }
    expect(sameKeyword(any, plain)).toBe(true)
    expect(sameKeyword(any, { ...plain, contentList: [{ content_nibble: 0x0600 }] })).toBe(false)
    expect(sameKeyword(any, { ...plain, dateList: saved.dateList, notDateFlag: true })).toBe(false)
  })
})

describe('keyword', () => {
  it('検索できない条件', () => {
    expect(conditionError(base)).toBeUndefined()
    expect(conditionError({ ...base, andKey: ' a ' })).toBeDefined()
    expect(conditionError({ ...base, andKey: '(ab', regExp: true })).toBeDefined()
    expect(conditionError({ ...base, services: [] })).toBeDefined()
    expect(conditionError({ ...base, days: base.days.map(() => false) })).toBeDefined()
  })
  it('除く言葉', () => {
    expect(notKey('ナビ　予告', true, false)).toBe('[再] ナビ 予告')
    expect(notKey('a.b', true, true)).toBe('(\\[再\\]|a\\.b)')
    expect(notKey('', false, true)).toBe('')
  })
  it('曜日と時間帯', () => {
    expect(dateList(base.days, false, '', '')).toBe('')
    const thu = base.days.map((_, i) => i === 4)
    expect(dateList(thu, false, '', '')).toBe('木-0:00-木-23:59')
    expect(dateList(thu, true, '21:30', '22:30')).toBe('木-21:30-木-22:30')
    expect(dateList(base.days.map((_, i) => i === 6), true, '23:30', '00:30')).toBe('土-23:30-日-00:30')
  })
  it('送る項目', () => {
    const p = searchParams(base)
    expect(p.getAll('serviceList')).toEqual(['1-2-3', '4-5-6'])
    expect(p.has('titleOnlyFlag')).toBe(true)
    expect(p.has('regExpFlag')).toBe(false)
  })
  it('番組名からキーワード', () => {
    expect(keywordFromTitle('[終]南田南弁護士は天才肌　＃１１[字][デ]')).toBe('南田南弁護士は天才肌')
    expect(keywordFromTitle('【連続テレビ小説】風、薫る 第5回▽別れ')).toBe('風、薫る')
  })
  it('番組表からのリンクは日本時間の曜日と前後30分', () => {
    const q = new URLSearchParams(keywordHref({ onid: 1, tsid: 2, sid: 3, title: 'ab', start: Date.parse('2026-12-31T00:10:00+09:00') }).split('?')[1])
    expect([q.get('day'), q.get('from'), q.get('to'), q.get('service')]).toEqual(['4', '23:40', '00:40', '1-2-3'])
  })
  it('バッチの初期値', () => {
    const c = { defaultBat: 'a', genreBat: { '3': 'b', '7': 'b' } }
    expect(defaultBat([3, 7, 2], c)).toBe('b')
    expect(defaultBat([3, 2, 2], c)).toBe('a')
    expect(defaultBat([], c)).toBe('a')
  })
  it('録画設定はオンのフラグだけ送り、フォルダは名前まで送る', () => {
    const s: RecSetting = {
      recEnabled: true, recMode: 3, priority: 3, tuijyuuFlag: true, pittariFlag: false, rebootFlag: false, continueRecFlag: false,
      suspendMode: 0, serviceMode: 0, tunerID: 0, partialRecFlag: 0, batFilePath: 'x', partialRecFolder: [],
      recFolderList: [{ recFolder: 'D:\\v', writePlugIn: 'w.dll', recNamePlugIn: 'n.dll', recNameOp: '$Title$.ts' }],
    }
    const p = new URLSearchParams()
    recSettingParams(p, s, 'C:\\b.bat')
    expect([p.get('tuijyuuFlag'), p.get('pittariFlag'), p.get('serviceMode'), p.get('useDefMarginFlag'), p.get('recName'), p.get('batFilePath')])
      .toEqual(['1', null, '1', '1', '$Title$.ts', 'C:\\b.bat'])
  })
})
