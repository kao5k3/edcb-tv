import { useEffect, useState } from 'react'
import { Play, Trash2, X } from 'lucide-react'
import { deleteRecorded, getRecordedInfo, type Recorded } from '../api/edcb'
import { playUrl } from '../lib/launcher'
import { recordedLabel, recordedState } from '../lib/recorded'
import { formatDate, formatTime } from '../lib/time'

export function RecordedDialog({ recorded, onClose, onDeleted }: {
  recorded: Recorded
  onClose: () => void
  onDeleted: () => void
}) {
  const [info, setInfo] = useState<string>()
  /** 録画ファイルが今あるか。undefined は確認中 */
  const [hasFile, setHasFile] = useState(recorded.recFilePath ? undefined : false)
  const [confirming, setConfirming] = useState(false)
  const [withFile, setWithFile] = useState(true)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  const start = Date.parse(recorded.startTime)
  const state = recordedState(recorded)

  useEffect(() => {
    // 確認を出しているときは、確認だけを閉じる
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || busy) return
      if (confirming) setConfirming(false)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, confirming, busy])

  useEffect(() => {
    getRecordedInfo(recorded.id).then(
      (r) => {
        setInfo(r.info)
        setHasFile(r.hasFile)
      },
      (e: Error) => {
        setInfo(`番組の説明を取得できません。（${e.message}）`)
        // 確認できないときは、押せるようにしておく（ファイルがなければ TVLauncher が知らせる）
        setHasFile(!!recorded.recFilePath)
      },
    )
  }, [recorded.id, recorded.recFilePath])

  function ask() {
    setWithFile(true)
    setFailure(undefined)
    setConfirming(true)
  }

  async function remove() {
    setBusy(true)
    setFailure(undefined)
    try {
      await deleteRecorded(recorded.id, withFile && !!recorded.recFilePath)
      onDeleted()
    } catch (e) {
      setFailure(`削除できませんでした。${(e as Error).message}`)
      setBusy(false)
    }
  }

  return (
    <>
    <div className="overlay" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <p className="time">
          {recorded.serviceName}　{formatDate(start)} {formatTime(start)} 〜{' '}
          {formatTime(start + recorded.durationSecond * 1000)}
        </p>
        <h2>{recorded.title || '番組情報なし'}</h2>
        <p className={`badge ${state}`}>{recordedLabel[state]}</p>
        {state !== 'done' && <p>{recorded.comment}</p>}
        {info && <p className="detail">{info}</p>}
        {recorded.recFilePath && <p className="file">{recorded.recFilePath}</p>}
        {hasFile === false && <p className="result">録画ファイルがありません（移動か削除されています）。</p>}
        <div className="actions">
          {hasFile
            // 閉じるのはリンクが開かれた後（先に消すとリンクが働かない）
            ? <a className="watch" href={playUrl(recorded.id)} onClick={() => setTimeout(onClose)}><Play aria-hidden />再生する</a>
            : <button type="button" disabled><Play aria-hidden />再生する</button>}
          <button type="button" className="danger" onClick={ask}><Trash2 aria-hidden />削除</button>
          <button type="button" onClick={onClose}><X aria-hidden />とじる</button>
        </div>
      </div>
    </div>
    {confirming && (
      <div className="overlay">
        <div className="dialog" role="alertdialog" aria-modal="true">
          <h2>この録画結果を削除しますか？</h2>
          <p>{recorded.title || '番組情報なし'}</p>
          {recorded.recFilePath && (
            <>
              <label className="check">
                <input type="checkbox" checked={withFile} disabled={busy} onChange={(e) => setWithFile(e.target.checked)} />
                コンテンツも削除する
              </label>
              <p className="note">{withFile ? '録画したファイルも消えます。元に戻せません。' : '録画したファイルは残ります。'}</p>
            </>
          )}
          {failure && <p className="result" role="alert">{failure}</p>}
          <div className="actions">
            <button type="button" className="danger" disabled={busy} onClick={remove}><Trash2 aria-hidden />削除する</button>
            <button type="button" disabled={busy} onClick={() => setConfirming(false)}><X aria-hidden />キャンセル</button>
          </div>
        </div>
      </div>
    )}
    </>
  )
}
