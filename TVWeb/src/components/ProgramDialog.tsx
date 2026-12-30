import { useEffect, useState } from 'react'
import { Ban, Circle, Play, Search, Trash2, X } from 'lucide-react'
import { addReserve, deleteReserve, getProgramDetail, setReserveEnabled, type ServiceKey } from '../api/edcb'
import { genre } from '../lib/guide'
import { keywordHref } from '../lib/keyword'
import { liveUrl } from '../lib/launcher'
import { eventKey, isRecording, reserveState, reservesByEvent, stateLabel } from '../lib/reserves'
import { formatDate, formatTime } from '../lib/time'
import type { Reserves } from '../useReserves'

export interface Target extends ServiceKey {
  eid: number
  /** 予約一覧から開いたとき（時刻指定の予約は番組に対応しないので ID で引く） */
  reserveID?: number
  title: string
  station: string
  start: number
  end?: number
  detail?: string
  /** 番組表から開いたときは「キーワード予約」を出す */
  fromGuide?: boolean
  /** 検索画面から開いたときは、予約一覧と同じく「予約削除」を出す */
  fromSearch?: boolean
  contentInfoList?: { content_nibble: number }[]
}

export function ProgramDialog({ target, reserves, now, onClose }: {
  target: Target
  reserves: Reserves
  now: number
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()

  // 予約一覧のデータには番組の説明がないので、開いたときに取得する
  const [fetched, setFetched] = useState<string>()
  const { onid, tsid, sid, eid } = target
  // 時刻指定の予約(eid=65535)は、対応する番組がない
  const needsDetail = target.detail === undefined && eid !== 65535
  useEffect(() => {
    if (!needsDetail) return
    getProgramDetail({ onid, tsid, sid, eid }).then(
      setFetched,
      (e: Error) => setFetched(`番組の説明を取得できません。（${e.message}）`),
    )
  }, [needsDetail, onid, tsid, sid, eid])
  const detail = target.detail ?? fetched

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const find = (list: NonNullable<Reserves['reserves']>) =>
    target.reserveID !== undefined
      ? list.find((r) => r.reserveID === target.reserveID)
      : reservesByEvent(list).get(eventKey(target))

  const reserve = reserves.reserves && find(reserves.reserves)
  const state = reserveState(reserve, target.end, now)
  const fromList = target.reserveID !== undefined
  const recording = !!reserve && isRecording(reserve, now)
  const onAir = target.start <= now && (target.end === undefined || now < target.end)

  // 書き換えた後は、成功でも失敗でも録画PCの状態を取り直して表示する
  async function run(action: () => Promise<void>, done: string, close = false) {
    setBusy(true)
    setMessage(undefined)
    try {
      await action()
      const list = await reserves.reload()
      const after = list && find(list)
      // 録画できない・一部だけになるときは、知らせるために閉じない
      if (close && !(after?.recSetting.recEnabled && after.overlapMode !== 0)) onClose()
      else setMessage(
        after?.recSetting.recEnabled && after.overlapMode === 2
          ? '予約しましたが、同じ時間の録画が多いため、この番組は録画できません。'
          : after?.recSetting.recEnabled && after.overlapMode === 1
            ? '予約しましたが、同じ時間の録画があるため、一部しか録画できません。'
            : done,
      )
    } catch (e) {
      await reserves.reload()
      setMessage(`できませんでした。${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  const add = () =>
    run(async () => {
      // 他の画面で予約されていたら、二重に登録しない
      const list = await reserves.reload()
      if (!list) throw new Error('予約の状態を確認できません。')
      if (!find(list)) await addReserve(target)
    }, '録画を予約しました。', true)

  /** 予約は残して、無効にする */
  const disable = () => run(() => setReserveEnabled(reserve!.reserveID, false), '録画を取りやめました。', true)

  // 削除できたら、表示する予約がなくなるので閉じる
  async function remove() {
    setBusy(true)
    setMessage(undefined)
    try {
      await deleteReserve(reserve!.reserveID)
      await reserves.reload()
      onClose()
    } catch (e) {
      await reserves.reload()
      setMessage(`予約を削除できませんでした。${(e as Error).message}`)
      setBusy(false)
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <p className="time">
          {target.station}　{formatDate(target.start)} {formatTime(target.start)} 〜{' '}
          {target.end !== undefined && formatTime(target.end)}
        </p>
        <h2>{target.title || '番組情報なし'}</h2>
        {stateLabel[state] && (
          <p className={`badge ${recording ? 'recording' : state}`}>{recording ? '録画中' : stateLabel[state]}</p>
        )}
        {detail && <p className="detail">{detail}</p>}
        {message && <p className="result" role="status">{message}</p>}
        {reserves.error && <p className="result">予約の状態を取得できません。（{reserves.error}）</p>}

        <div className="actions">
            {onAir && (
              // 閉じるのはリンクが開かれた後（先に消すとリンクが働かない）
              <a className="watch" href={liveUrl(target)} onClick={() => setTimeout(onClose)}><Play aria-hidden />視聴する</a>
            )}
            {reserves.reserves && state === 'none' && target.end !== undefined && (
              <button type="button" className="primary" disabled={busy} onClick={add}><Circle aria-hidden className="rec" />録画する</button>
            )}
            {/* 予約一覧と検索はラベルで切り替えるので、この下の切り替えは番組表から開いたときだけ出す */}
            {target.fromGuide && (state === 'reserved' || state === 'partial' || state === 'shortage') && (
              <>
                <button type="button" className="danger" disabled={busy}
                  onClick={remove}><Trash2 aria-hidden />予約削除</button>
                {/* 録画中に無効にすると録画結果に残らずバッチも動かないので、録画中は出さない */}
                {!recording && <button type="button" disabled={busy} onClick={disable}><Ban aria-hidden />無効</button>}
              </>
            )}
            {target.fromGuide && state === 'disabled' && (
              <button type="button" className="primary" disabled={busy}
                onClick={() => run(() => setReserveEnabled(reserve!.reserveID, true), '録画を予約しました。', true)}>
                <Circle aria-hidden className="rec" />録画する
              </button>
            )}
            {target.fromGuide && (
              <a className="keyword-link" href={keywordHref({ ...target, genre: genre(target) })}><Search aria-hidden />キーワード予約</a>
            )}
            {(fromList || target.fromSearch) && reserve && !recording && (
              <button type="button" className="danger" disabled={busy} onClick={remove}><Trash2 aria-hidden />予約削除</button>
            )}
            <button type="button" disabled={busy} onClick={onClose}><X aria-hidden />とじる</button>
        </div>
      </div>
    </div>
  )
}
