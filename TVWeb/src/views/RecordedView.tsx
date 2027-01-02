import { useCallback, useEffect, useState } from 'react'
import { getRecorded, type Recorded } from '../api/edcb'
import { RecordedDialog } from '../components/RecordedDialog'
import { StationLogo } from '../components/StationLogo'
import { recordedLabel, recordedState } from '../lib/recorded'
import { formatDate, formatTime } from '../lib/time'

const PAGE = 50

export function RecordedView() {
  const [list, setList] = useState<Recorded[]>()
  const [error, setError] = useState<string>()
  const [count, setCount] = useState(PAGE)
  const [target, setTarget] = useState<Recorded>()

  const load = useCallback(() => {
    setError(undefined)
    getRecorded().then(setList, (e: Error) => setError(e.message))
  }, [])
  useEffect(load, [load])

  return (
    <div className="scroll">
      {error && (
        <p className="message">
          録画結果を取得できません。録画PCの電源を確認してください。（{error}）
          <button type="button" onClick={load}>もう一度</button>
        </p>
      )}
      {!list && !error && <p className="message">読み込んでいます…</p>}
      {list && list.length === 0 && <p className="message">録画した番組はありません。</p>}
      <ul className="reserves recorded">
        {list?.slice(0, count).map((r) => {
          const start = Date.parse(r.startTime)
          const state = recordedState(r)
          return (
            <li key={r.id}>
              <span className={`badge ${state}`}>{recordedLabel[state]}</span>
              <button type="button" className="row" onClick={() => setTarget(r)}>
                <span className="when">
                  {formatDate(start)} {formatTime(start)} 〜 {formatTime(start + r.durationSecond * 1000)}
                </span>
                <span className="station"><StationLogo service={r} />{r.serviceName}</span>
                <span className="title">{r.title}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {list && list.length > count && (
        <button type="button" className="more" onClick={() => setCount(count + PAGE)}>もっと見る</button>
      )}
      {target && (
        <RecordedDialog recorded={target} onClose={() => setTarget(undefined)}
          onDeleted={() => { setTarget(undefined); load() }} />
      )}
    </div>
  )
}
