import { useCallback, useEffect, useRef, useState } from 'react'
import { getPrograms, getServices, serviceId, type Program, type Service } from '../api/edcb'
import { ChannelCard } from '../components/ChannelCard'
import type { AppConfig } from '../config'
import { pickOnAir } from '../lib/programs'
import { epgRangeQuery } from '../lib/time'
import { useTab } from '../useTab'

const TICK = 15000
const RETRY = 3000

export function NowView({ config }: { config: AppConfig }) {
  const [tab, setTab] = useTab(config)
  const [services, setServices] = useState<Map<string, Service>>()
  const [programs, setPrograms] = useState<Program[]>([])
  const [now, setNow] = useState(Date.now)
  const [error, setError] = useState<Error>()

  // 失敗したときは前の表示を残して、少し待って取り直す
  const reload = useCallback(async () => {
    try {
      const [serviceList, programList] = await Promise.all([getServices(), getPrograms(epgRangeQuery(new Date(), 3))])
      setServices(new Map(serviceList.map((s) => [serviceId(s), s])))
      setPrograms(programList)
      setNow(Date.now())
      setError(undefined)
    } catch (e) {
      setError(e as Error)
    }
  }, [])

  // スリープから復帰した直後はネットワークがまだつながっていないので、取れるまで繰り返す。
  // 失敗のたびに error が別のものになり、次の待ち時間はその失敗から数え直す
  useEffect(() => {
    if (!error) return
    const timer = setTimeout(reload, RETRY)
    return () => clearTimeout(timer)
  }, [error, reload])

  useEffect(() => {
    void reload()
    const refresh = setInterval(reload, config.refreshMinutes * 60000)
    const tick = setInterval(() => setNow(Date.now()), TICK)
    // TVTest を閉じて戻ってきたときに古い番組を出さない
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(refresh)
      clearInterval(tick)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [reload, config.refreshMinutes])

  const onAir = pickOnAir(programs, now)
  const scroll = useRef<HTMLDivElement>(null)

  return (
    <>
      <div className="toolbar tabs">
        {config.tabs.map((t, i) => (
          <button key={t.name} type="button" aria-pressed={i === tab} onClick={() => { setTab(i); scroll.current?.scrollTo(0, 0) }}>
            {t.name}
          </button>
        ))}
      </div>
      {error && (
        <p className="message">
          番組の情報を取得できません。録画PCの電源を確認してください。（{error.message}）
          <button type="button" onClick={reload}>もう一度</button>
        </p>
      )}
      {!services && !error && <p className="message">読み込んでいます…</p>}
      {services && (
        <div className="scroll" ref={scroll}>
        <main className="channels">
          {config.tabs[tab].channels.map(({ id }) => {
            const service = services.get(id)
            return service && <ChannelCard key={id} service={service} onAir={onAir.get(id)} now={now} />
          })}
        </main>
        </div>
      )}
    </>
  )
}
