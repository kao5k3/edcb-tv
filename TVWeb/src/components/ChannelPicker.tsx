import { useState } from 'react'
import type { AppConfig } from '../config'

export function ChannelPicker({ config, selected, names, onDone }: {
  config: AppConfig
  selected: string[]
  names: (id: string) => string
  onDone: (ids: string[]) => void
}) {
  const [tab, setTab] = useState(0)
  const [ids, setIds] = useState(() => new Set(selected))
  const channels = config.tabs[tab].channels

  const change = (targets: string[], on: boolean) =>
    setIds((current) => {
      const next = new Set(current)
      for (const id of targets) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })

  return (
    <div className="overlay">
      <div className="dialog picker" role="dialog" aria-modal="true">
        <div className="toolbar">
          {config.tabs.map((t, i) => (
            <button key={t.name} type="button" aria-pressed={i === tab} onClick={() => setTab(i)}>{t.name}</button>
          ))}
          <span className="space" />
          <button type="button" onClick={() => change(channels.map((c) => c.id), true)}>すべて選ぶ</button>
          <button type="button" onClick={() => change(channels.map((c) => c.id), false)}>すべて外す</button>
        </div>
        <div className="stations">
          {channels.map((c) => (
            <label key={c.id} className="check">
              <input type="checkbox" checked={ids.has(c.id)} onChange={(e) => change([c.id], e.target.checked)} />
              {names(c.id)}
            </label>
          ))}
        </div>
        <div className="actions">
          {/* 設定ファイルの順にそろえて返す */}
          <button type="button" className="primary"
            onClick={() => onDone(config.tabs.flatMap((t) => t.channels.map((c) => c.id)).filter((id) => ids.has(id)))}>
            決定
          </button>
        </div>
      </div>
    </div>
  )
}
