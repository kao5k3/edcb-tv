import { serviceId, type Reserve, type ServiceKey } from '../api/edcb'

export type ReserveState = 'none' | 'past' | 'reserved' | 'disabled' | 'partial' | 'shortage'

export const eventKey = (e: ServiceKey & { eid: number }) => `${serviceId(e)}-${e.eid}`

/** 番組に対応する予約を引くための表。時刻指定の予約(eid=65535)は番組に対応しない。 */
export const reservesByEvent = (reserves: Reserve[]) =>
  new Map(reserves.filter((r) => r.eid !== 65535).map((r) => [eventKey(r), r]))

export function reserveState(reserve: Reserve | undefined, end: number | undefined, now: number): ReserveState {
  if (end !== undefined && end <= now) return 'past'
  if (!reserve) return 'none'
  if (!reserve.recSetting.recEnabled) return 'disabled'
  if (reserve.overlapMode === 2) return 'shortage'
  if (reserve.overlapMode === 1) return 'partial'
  return 'reserved'
}

/** 放送時間内で録画が有効なら録画中とみなす（実際に書けているかは調べない） */
export function isRecording(reserve: Reserve, now: number): boolean {
  const start = Date.parse(reserve.startTime)
  return reserve.recSetting.recEnabled && reserve.overlapMode !== 2
    && start <= now && now < start + reserve.durationSecond * 1000
}

export const isAutoReserve = (r: Reserve) => r.comment.startsWith('EPG自動予約')

export const stateLabel: Record<ReserveState, string> = {
  none: '',
  past: '',
  reserved: '録画予約',
  disabled: '無効',
  partial: '一部だけ録画',
  shortage: '録画できません',
}
