import { useEffect, useState } from 'react'
import { Clock, Film, Folder, Search, Table2, Tv } from 'lucide-react'
import { SleepButton } from './components/SleepButton'
import { loadConfig, type AppConfig } from './config'
import { useReserves } from './useReserves'
import { GuideView } from './views/GuideView'
import { KeywordView } from './views/KeywordView'
import { LibraryView } from './views/LibraryView'
import { NowView } from './views/NowView'
import { RecordedView } from './views/RecordedView'
import { ReservesView } from './views/ReservesView'

// 画面を増やすときは、ここに足す。
const VIEWS = [
  { hash: '#now', name: '放送中', Icon: Tv },
  { hash: '#guide', name: '番組表', Icon: Table2 },
  { hash: '#keyword', name: '検索', Icon: Search },
  { hash: '#reserves', name: '予約一覧', Icon: Clock },
  { hash: '#recorded', name: '録画結果', Icon: Film },
  { hash: '#library', name: 'ライブラリ', Icon: Folder },
]

export function App() {
  const [config, setConfig] = useState<AppConfig>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    loadConfig().then(setConfig, (e: Error) => setError(e.message))
  }, [])

  if (error) return <p className="message">設定ファイルを読めません: {error}</p>
  if (!config) return <p className="message">読み込んでいます…</p>
  return <Screens config={config} />
}

function Screens({ config }: { config: AppConfig }) {
  const [hash, setHash] = useState(location.hash)
  const reserves = useReserves(config.refreshMinutes)
  // '#keyword?...' のように、後ろに初期値を付けられる
  const [path, ...rest] = hash.split('?')
  const query = rest.length ? rest.join('?') : undefined
  const view = VIEWS.some((v) => v.hash === path) ? path : VIEWS[0].hash

  useEffect(() => {
    const onChange = () => setHash(location.hash)
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  // 画面を切り替えたときは、予約を取り直す
  const { reload } = reserves
  useEffect(() => {
    void reload()
  }, [view, reload])

  return (
    <div className="app">
      <nav className="menu">
        {VIEWS.map((v) => (
          <a key={v.hash} href={v.hash} aria-current={v.hash === view ? 'page' : undefined}><v.Icon aria-hidden />{v.name}</a>
        ))}
        <SleepButton />
      </nav>
      {view === '#now' && <NowView config={config} />}
      {view === '#guide' && <GuideView config={config} reserves={reserves} />}
      {view === '#reserves' && <ReservesView reserves={reserves} />}
      {view === '#keyword' && (
        <KeywordView key={query ?? ''} config={config} reserves={reserves} params={new URLSearchParams(query)} />
      )}
      {view === '#recorded' && <RecordedView />}
      {view === '#library' && <LibraryView path={new URLSearchParams(query).get('path') ?? ''} />}
    </div>
  )
}
