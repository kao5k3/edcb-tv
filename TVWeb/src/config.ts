import type { KeywordConfig } from './lib/keyword'

const KEYWORD: KeywordConfig = {
  defaultBat: 'シリーズ.bat',
  genreBat: { '3': 'シリーズ＋副題＋連番.bat', '7': 'シリーズ＋副題＋連番.bat' },
}

export interface ChannelEntry {
  /** 設定ファイルを編集する人向けの名前。画面には EDCB の局名を出す。 */
  name: string
  /** "ネットワークID-TSID-サービスID" */
  id: string
}

export interface AppConfig {
  refreshMinutes: number
  guide: {
    /** 番組表で選べる日数 */
    days: number
    /** 番組表の1分あたりの高さ */
    pixelsPerMinute: number
  }
  tabs: { name: string; channels: ChannelEntry[] }[]
  /** キーワード予約の録画後バッチの初期値 */
  keyword: KeywordConfig
}

export async function loadConfig(): Promise<AppConfig> {
  const res = await fetch('./config.json', { cache: 'no-store' })
  if (!res.ok) throw new Error(`config.json (${res.status})`)
  const config = (await res.json()) as AppConfig
  if (!Array.isArray(config.tabs) || config.tabs.length === 0) throw new Error('tabs がありません')
  return {
    ...config,
    keyword: { ...KEYWORD, ...config.keyword },
    refreshMinutes: config.refreshMinutes > 0 ? config.refreshMinutes : 5,
    guide: { days: config.guide?.days ?? 8, pixelsPerMinute: config.guide?.pixelsPerMinute ?? 5 },
  }
}
