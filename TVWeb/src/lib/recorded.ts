import type { Recorded } from '../api/edcb'

export type RecordedState = 'done' | 'incomplete' | 'failed'

export function recordedState(r: Pick<Recorded, 'recStatus' | 'recFilePath'>): RecordedState {
  if (!r.recFilePath) return 'failed'
  return r.recStatus === 1 ? 'done' : 'incomplete'
}

export const recordedLabel: Record<RecordedState, string> = {
  done: '録画完了',
  incomplete: '途中まで',
  failed: '録画失敗',
}
