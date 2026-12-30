import { useEffect, useState } from 'react'
import { Power, X } from 'lucide-react'
import { sleepUrl } from '../lib/launcher'
import { Dialog } from '../components/Dialog'

const SECONDS = 10

/** テレビ関係のアプリを閉じて、この PC をスリープする。実際の操作は TVLauncher が行う */
export function SleepButton() {
  /** 残りの秒数。undefined なら数えていない */
  const [left, setLeft] = useState<number>()

  useEffect(() => {
    if (left === undefined) return
    if (left === 0) {
      setLeft(undefined)
      location.href = sleepUrl
      return
    }
    const timer = setTimeout(() => setLeft(left - 1), 1000)
    return () => clearTimeout(timer)
  }, [left])

  const cancel = () => setLeft(undefined)

  return (
    <>
      <button type="button" className="sleep" aria-label="終了してスリープ" title="終了してスリープ"
        onClick={() => setLeft(SECONDS)}>
        <Power aria-hidden />
      </button>
      {left !== undefined && (
        <Dialog className="countdown" onBackdrop={cancel}>
          <h2>パソコンをスリープします<br />マウスの電源を切ってください</h2>
          <p className="count" role="timer">{left}</p>
          <div className="actions">
            <button type="button" onClick={cancel}><X aria-hidden />キャンセル</button>
          </div>
        </Dialog>
      )}
    </>
  )
}
