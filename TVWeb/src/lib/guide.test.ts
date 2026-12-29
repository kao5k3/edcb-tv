import { describe, expect, it } from 'vitest'
import type { Program, Reserve } from '../api/edcb'
import { genre, layoutGuide, networkTab } from './guide'
import { isRecording, reserveState, reservesByEvent } from './reserves'
import { epgDayStart } from './time'
import { recordedState } from './recorded'

const at = (s: string) => Date.parse(`2026-12-${s}+09:00`)

describe('isRecording', () => {
  const start = Date.parse('2026-12-29T10:00:00+09:00')
  const r = (recEnabled: boolean, overlapMode = 0) =>
    ({ startTime: '2026-12-29T10:00:00+09:00', durationSecond: 60, overlapMode, recSetting: { recEnabled } }) as Reserve
  it('放送時間内で録画が有効なときだけ録画中', () => {
    expect(isRecording(r(true), start)).toBe(true)
    expect(isRecording(r(true, 1), start)).toBe(true)
    expect(isRecording(r(true), start - 1)).toBe(false)
    expect(isRecording(r(true), start + 60000)).toBe(false)
    expect(isRecording(r(false), start)).toBe(false)
    expect(isRecording(r(true, 2), start)).toBe(false)
  })
})

describe('recordedState', () => {
  it('ファイルの有無と結果で分ける', () => {
    expect(recordedState({ recStatus: 1, recFilePath: 'a.ts' })).toBe('done')
    expect(recordedState({ recStatus: 13, recFilePath: 'a.ts' })).toBe('incomplete')
    expect(recordedState({ recStatus: 7, recFilePath: '' })).toBe('failed')
  })
})

describe('genre', () => {
  const p = (...nibbles: number[]) => ({ onid: 1, tsid: 1, sid: 1, eid: 1, contentInfoList: nibbles.map((content_nibble) => ({ content_nibble })) })
  it('大分類を返す。拡張情報は飛ばす', () => {
    expect(genre(p(0x0204))).toBe(2)
    expect(genre(p(0x0e00, 0x0700))).toBe(7)
    expect(genre(p(0x0f0f))).toBeUndefined()
    expect(genre(p())).toBeUndefined()
  })
})

describe('epgDayStart', () => {
  it('4時で日が変わる', () => {
    expect(epgDayStart(at('29T03:59:59'))).toBe(at('28T04:00:00'))
    expect(epgDayStart(at('29T04:00:00'))).toBe(at('29T04:00:00'))
  })
})

describe('layoutGuide', () => {
  const program = (eid: number, start: string, durationSecond?: number): Program => ({
    onid: 1,
    tsid: 2,
    sid: 3,
    eid,
    startTime: new Date(at(start)).toISOString(),
    durationSecond,
  })
  const layout = (list: Program[]) =>
    layoutGuide(list, at('29T04:00:00'), at('30T04:00:00')).get('1-2-3')!

  it('表の範囲からはみ出す部分を切る', () => {
    const [head, tail] = layout([program(1, '29T03:30:00', 3600), program(2, '30T03:30:00', 3600)])
    expect([head.top, head.height]).toEqual([0, 30])
    expect([tail.top, tail.height]).toEqual([23.5 * 60, 30])
  })
  it('終了が未定なら次の番組まで', () => {
    const [first] = layout([program(2, '29T06:00:00', 600), program(1, '29T05:00:00')])
    expect([first.program.eid, first.top, first.height]).toEqual([1, 60, 60])
  })
})

describe('networkTab', () => {
  it('放送の種類を分ける', () => {
    expect(['32736-32736-1024', '4-16592-141', '6-24608-299', '7-1-2'].map(networkTab)).toEqual([1, 3, 5, 5])
  })
})

describe('予約の状態', () => {
  const reserve = (over: Partial<Reserve> = {}): Reserve => ({
    onid: 1,
    tsid: 2,
    sid: 3,
    eid: 4,
    reserveID: 1,
    title: '',
    stationName: '',
    startTime: '',
    durationSecond: 60,
    comment: '',
    overlapMode: 0,
    recSetting: { recEnabled: true },
    ...over,
  })

  it('状態を判定する', () => {
    expect(reserveState(undefined, 10, 0)).toBe('none')
    expect(reserveState(reserve(), 10, 10)).toBe('past')
    expect(reserveState(reserve(), 10, 0)).toBe('reserved')
    expect(reserveState(reserve({ overlapMode: 2 }), 10, 0)).toBe('shortage')
    expect(reserveState(reserve({ recSetting: { recEnabled: false } }), 10, 0)).toBe('disabled')
  })
  it('時刻指定の予約は番組に対応させない', () => {
    expect([...reservesByEvent([reserve(), reserve({ eid: 65535 })]).keys()]).toEqual(['1-2-3-4'])
  })
})
