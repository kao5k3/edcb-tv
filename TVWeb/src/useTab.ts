import { useState } from 'react'
import type { AppConfig } from './config'

const STORAGE = 'channels.tab'

/** 地デジ・BS・CS の選択。放送中と番組表で共通にして、次に開いたときも引き継ぐ */
export function useTab(config: AppConfig) {
  // 設定ファイルでタブの並びを変えてもずれないように、名前で覚える。覚えた名前がなければ先頭
  const [tab, setTab] = useState(() => {
    const saved = localStorage.getItem(STORAGE)
    return Math.max(0, config.tabs.findIndex((t) => t.name === saved))
  })
  const select = (i: number) => {
    localStorage.setItem(STORAGE, config.tabs[i].name)
    setTab(i)
  }
  return [tab, select] as const
}
