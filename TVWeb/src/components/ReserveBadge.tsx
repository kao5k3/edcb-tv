import type { Reserve } from '../api/edcb'
import { isRecording, reserveState, stateLabel } from '../lib/reserves'

/** 一覧の行の左に出す、予約の状態のラベル。押すと onToggle を呼ぶ。予約がない番組では場所だけ空ける */
export function ReserveBadge({ reserve, end, now, busy, onToggle }: {
  reserve?: Reserve
  end?: number
  now: number
  busy: boolean
  onToggle: (r: Reserve) => void
}) {
  const state = reserveState(reserve, end, now)
  if (!reserve || !stateLabel[state]) return <span className="badge" />
  const recording = isRecording(reserve, now)
  return (
    <button type="button" className={`badge ${recording ? 'recording' : state}`} disabled={busy}
      title={recording ? '押すと予約を削除して録画を止めます' : reserve.recSetting.recEnabled ? '押すと「無効」にします' : '押すと録画予約にします'}
      onClick={() => onToggle(reserve)}>
      {recording ? '録画中' : stateLabel[state]}
    </button>
  )
}
