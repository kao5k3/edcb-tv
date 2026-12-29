import { useState } from 'react'
import { deleteReserve, setReserveEnabled, type Reserve } from '../api/edcb'
import { ProgramDialog, type Target } from '../components/ProgramDialog'
import { isAutoReserve, isRecording, reserveState, stateLabel } from '../lib/reserves'
import { formatDate, formatTime } from '../lib/time'
import { useNow, type Reserves } from '../useReserves'

export function ReservesView({ reserves }: { reserves: Reserves }) {
  const now = useNow()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  const [target, setTarget] = useState<Target>()

  // ラベルを押すたびに有効と無効を切り替える。予約は消さないので、もう一度押せば戻る。
  // 録画中は、無効にすると録画結果に残らずバッチも動かないので、予約を削除して止める
  async function toggle(r: Reserve) {
    // 画面の表示より新しい時刻で判定する
    const recording = isRecording(r, Date.now())
    setBusy(true)
    setFailure(undefined)
    try {
      if (recording) await deleteReserve(r.reserveID)
      else await setReserveEnabled(r.reserveID, !r.recSetting.recEnabled)
    } catch (e) {
      setFailure(`「${r.title}」${recording ? 'の予約を削除' : 'を変更'}できませんでした。${(e as Error).message}`)
    } finally {
      await reserves.reload()
      setBusy(false)
    }
  }

  function toTarget(r: Reserve): Target {
    const start = Date.parse(r.startTime)
    return { ...r, station: r.stationName, start, end: start + r.durationSecond * 1000 }
  }

  const list = (reserves.reserves ?? [])
    .map((r) => {
      const start = Date.parse(r.startTime)
      return { r, start, end: start + r.durationSecond * 1000 }
    })
    .filter((v) => v.end > now)
    .sort((a, b) => a.start - b.start)

  return (
    <div className="scroll">
      {reserves.error && (
        <p className="message">
          予約を取得できません。録画PCの電源を確認してください。（{reserves.error}）
          <button type="button" onClick={reserves.reload}>もう一度</button>
        </p>
      )}
      {failure && <p className="message result" role="alert">{failure}</p>}
      {!reserves.reserves && !reserves.error && <p className="message">読み込んでいます…</p>}
      {reserves.reserves && list.length === 0 && <p className="message">録画の予約はありません。</p>}
      <ul className="reserves">
        {list.map(({ r, start, end }) => {
          const recording = isRecording(r, now)
          const state = reserveState(r, end, now)
          return (
            <li key={r.reserveID}>
              <button type="button" className={`badge ${recording ? 'recording' : state}`} disabled={busy}
                title={recording ? '押すと予約を削除して録画を止めます' : r.recSetting.recEnabled ? '押すと「無効」にします' : '押すと録画予約にします'}
                onClick={() => toggle(r)}>
                {recording ? '録画中' : stateLabel[state]}
              </button>
              <button type="button" className="row"
                onClick={() => setTarget(toTarget(r))}>
                <span className="when">{formatDate(start)} {formatTime(start)} 〜 {formatTime(end)}</span>
                <span className="station">{r.stationName}</span>
                <span className="title">{r.title}</span>
                <span className="source">{isAutoReserve(r) ? 'キーワード' : ''}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {target && <ProgramDialog target={target} reserves={reserves} now={now} onClose={() => setTarget(undefined)} />}
    </div>
  )
}
