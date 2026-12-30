import { Power } from 'lucide-react'
import { sleepUrl } from '../lib/launcher'

/** この PC をスリープする。カウントダウンと実際の操作は TVLauncher が行う */
export function SleepButton() {
  return (
    <button type="button" className="sleep" aria-label="終了してスリープ" title="終了してスリープ"
      onClick={() => { location.href = sleepUrl }}>
      <Power aria-hidden />
    </button>
  )
}
