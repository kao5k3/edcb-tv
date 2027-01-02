import { useState } from 'react'
import type { Reserve } from '../api/edcb'
import { ProgramDialog, type Target } from '../components/ProgramDialog'
import { ReserveBadge } from '../components/ReserveBadge'
import { StationLogo } from '../components/StationLogo'
import { isAutoReserve, toggleReserve } from '../lib/reserves'
import { formatDate, formatTime } from '../lib/time'
import { useNow, type Reserves } from '../useReserves'

export function ReservesView({ reserves }: { reserves: Reserves }) {
  const now = useNow()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  const [target, setTarget] = useState<Target>()

  async function toggle(r: Reserve) {
    setBusy(true)
    setFailure(undefined)
    setFailure(await toggleReserve(r))
    await reserves.reload()
    setBusy(false)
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
        {list.map(({ r, start, end }) => (
          <li key={r.reserveID}>
            <ReserveBadge reserve={r} end={end} now={now} busy={busy} onToggle={toggle} />
            <button type="button" className="row"
              onClick={() => setTarget(toTarget(r))}>
              <span className="when">{formatDate(start)} {formatTime(start)} 〜 {formatTime(end)}</span>
              <span className="station"><StationLogo service={r} />{r.stationName}</span>
              <span className="title">{r.title}</span>
              <span className="source">{isAutoReserve(r) ? 'キーワード' : ''}</span>
            </button>
          </li>
        ))}
      </ul>
      {target && <ProgramDialog target={target} reserves={reserves} now={now} onClose={() => setTarget(undefined)} />}
    </div>
  )
}
