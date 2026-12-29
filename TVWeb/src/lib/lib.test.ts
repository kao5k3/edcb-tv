import { describe, expect, it } from 'vitest'
import type { Program } from '../api/edcb'
import { liveUrl } from './launcher'
import { pickOnAir } from './programs'
import { epgRangeQuery } from './time'

const at = (s: string) => new Date(`2026-12-29T${s}+09:00`)

describe('epgRangeQuery', () => {
  it('4時以降は当日', () => {
    expect(epgRangeQuery(at('04:00:00'), 3)).toBe('date=2026-12-29&hour=4&interval=3')
  })
  it('0〜3時は前日の24〜27時', () => {
    expect(epgRangeQuery(at('03:59:00'), 3)).toBe('date=2026-12-28&hour=27&interval=3')
  })
  it('年をまたぐ', () => {
    expect(epgRangeQuery(new Date('2027-01-01T00:30:00+09:00'), 1)).toBe(
      'date=2026-12-31&hour=24&interval=1',
    )
  })
})

describe('pickOnAir', () => {
  const program = (start: string, durationSecond: number | undefined, title: string): Program => ({
    onid: 1,
    tsid: 2,
    sid: 3,
    eid: 1,
    startTime: at(start).toISOString(),
    durationSecond,
    shortInfo: { event_name: title, text_char: '' },
  })
  const titleAt = (list: Program[], time: string) => pickOnAir(list, at(time).getTime()).get('1-2-3')?.title

  const list = [program('20:00:00', 1800, 'B'), program('19:00:00', 3600, 'A')]
  it('境目では次の番組になる', () => {
    expect(titleAt(list, '19:59:59')).toBe('A')
    expect(titleAt(list, '20:00:00')).toBe('B')
  })
  it('終了後で次がなければ何も返さない', () => {
    expect(titleAt(list, '20:30:00')).toBeUndefined()
  })
  it('終了時刻が未定の番組は放送中とみなす', () => {
    expect(titleAt([program('19:00:00', undefined, 'C')], '23:00:00')).toBe('C')
  })
})

describe('liveUrl', () => {
  it('3つの番号を並べる', () => {
    expect(liveUrl({ onid: 32736, tsid: 32736, sid: 1024 })).toBe('tvlauncher://live/32736/32736/1024')
  })
})
