import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getPrograms, getServicePrograms, getServices, logoUrl, serviceId, type Program, type Service } from '../api/edcb'
import { ProgramDialog, type Target } from '../components/ProgramDialog'
import type { AppConfig } from '../config'
import { genre, layoutGuide, networkTab, type Block } from '../lib/guide'
import { eventKey, reserveState, reservesByEvent, stateLabel } from '../lib/reserves'
import { addDays, epgDayStart, epgRangeQuery, formatDate, formatTime } from '../lib/time'
import { useDragScroll } from '../useDragScroll'
import { useNow, type Reserves } from '../useReserves'

/** 表の始まり（4時）からの時間 */
const JUMPS = [
  { name: '朝', hours: 2 },
  { name: '昼', hours: 8 },
  { name: '夜', hours: 15 },
  { name: '深夜', hours: 20 },
]

/** 週間表示の日数。API が一度に返せるのは 200 時間まで */
const MAX_WEEK_DAYS = 8

interface Column {
  key: string
  head: ReactNode
  service: Service
  /** この列の表の始まり（4時） */
  from: number
  blocks: Block[]
}

export function GuideView({ config, reserves }: { config: AppConfig; reserves: Reserves }) {
  const now = useNow()
  const today = epgDayStart(now)
  const [tab, setTab] = useState(0)
  const [offset, setOffset] = useState(0)
  /** 週間表示している局。undefined なら1日の番組表 */
  const [week, setWeek] = useState<string>()
  const [services, setServices] = useState<Map<string, Service>>()
  const [programs, setPrograms] = useState<{ key: string; list: Program[] }>()
  const [error, setError] = useState<string>()
  const [target, setTarget] = useState<Target>()
  const scroll = useRef<HTMLDivElement>(null)
  const drag = useDragScroll()
  /** 週間表示から戻るときの表示位置 */
  const back = useRef<{ key: string; left: number; top: number }>(undefined)

  const ppm = config.guide.pixelsPerMinute
  const weekDays = Math.min(config.guide.days, MAX_WEEK_DAYS)
  const from = week ? today : addDays(today, offset)
  /** 表示中の内容を区別する。取得した番組と表示位置はこれに対応させる */
  const key = week ? `${week}:${from}` : `${tab}:${from}`

  const load = useCallback(async () => {
    try {
      const tabs = [...new Set(config.tabs[tab].channels.map((c) => networkTab(c.id)))]
      const [serviceList, ...lists] = await Promise.all([
        getServices(),
        ...(week
          ? [getServicePrograms(week, epgRangeQuery(new Date(from), 24 * weekDays))]
          : tabs.map((t) => getPrograms(epgRangeQuery(new Date(from), 24), t))),
      ])
      setServices(new Map(serviceList.map((s) => [serviceId(s), s])))
      return { key, list: lists.flat() }
    } catch (e) {
      return (e as Error).message
    }
  }, [config, tab, week, weekDays, from, key])

  useEffect(() => {
    // 日や種類を切り替えた後に、前の要求の結果で上書きしない
    let current = true
    const update = async () => {
      const result = await load()
      if (!current) return
      if (typeof result === 'string') setError(result)
      else {
        setPrograms(result)
        setError(undefined)
      }
    }
    void update()
    const timer = setInterval(update, config.refreshMinutes * 60000)
    return () => {
      current = false
      clearInterval(timer)
    }
  }, [load, config.refreshMinutes])

  const columns = useMemo(() => {
    if (!services || programs?.key !== key) return undefined
    const logo = (s: Service) => (
      <img src={logoUrl(s)} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
    )
    if (week) {
      const service = services.get(week)
      if (!service) return []
      return Array.from({ length: weekDays }, (_, i): Column => {
        const day = addDays(from, i)
        return {
          key: String(day),
          head: <span className="head">{formatDate(day)}</span>,
          service,
          from: day,
          blocks: layoutGuide(programs.list, day, addDays(day, 1)).get(week) ?? [],
        }
      })
    }
    const layout = layoutGuide(programs.list, from, addDays(from, 1))
    return config.tabs[tab].channels.flatMap(({ id }): Column[] => {
      const service = services.get(id)
      if (!service) return []
      const head = (
        <button type="button" className="head" title="1週間の番組表を見る"
          onClick={() => {
            back.current = { key, left: scroll.current?.scrollLeft ?? 0, top: scroll.current?.scrollTop ?? 0 }
            setWeek(id)
          }}>
          {logo(service)}
          {service.service_name}
        </button>
      )
      return [{ key: id, head, service, from, blocks: layout.get(id) ?? [] }]
    })
  }, [services, programs, key, week, weekDays, from, tab, config])
  const byEvent = useMemo(() => reservesByEvent(reserves.reserves ?? []), [reserves.reserves])

  /** 表の始まり（4時）からの分で、縦の位置を合わせる */
  const scrollToMinutes = useCallback((minutes: number) => scroll.current?.scrollTo({ top: minutes * ppm }), [ppm])
  /** 現在時刻の少し前 */
  const nowMinutes = () => (Date.now() - today) / 60000 - 20

  // 表が出たら、今日と週間は現在時刻の少し前、他の日は朝から見せる
  const shownKey = columns ? key : undefined
  useEffect(() => {
    if (!shownKey) return
    if (back.current?.key === shownKey) {
      scroll.current?.scrollTo(back.current.left, back.current.top)
      back.current = undefined
    } else {
      scroll.current?.scrollTo(0, (week || offset === 0 ? (Date.now() - today) / 60000 - 20 : JUMPS[0].hours * 60) * ppm)
    }
    // 表示する内容が変わったときだけ動かす
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownKey])

  const page = (direction: number) =>
    scroll.current?.scrollBy({ left: direction * scroll.current.clientWidth * 0.8, behavior: 'smooth' })

  const open = (service: Service, { program, start, end }: Block) =>
    setTarget({
      ...program,
      fromGuide: true,
      title: program.shortInfo?.event_name ?? '',
      station: service.service_name,
      start,
      end: program.durationSecond === undefined ? undefined : end,
      detail: [program.shortInfo?.text_char, program.extInfo?.text_char].filter(Boolean).join('\n\n'),
    })

  const station = week ? services?.get(week) : undefined

  return (
    <>
      <div className="toolbar">
        {week ? (
          <>
            <button type="button" onClick={() => setWeek(undefined)}>← 番組表にもどる</button>
            <h2>{station?.service_name}　1週間の番組表</h2>
          </>
        ) : (
          config.tabs.map((t, i) => (
            <button key={t.name} type="button" aria-pressed={i === tab} onClick={() => setTab(i)}>{t.name}</button>
          ))
        )}
        <span className="space" />
        {(week || offset === 0) && <button type="button" onClick={() => scrollToMinutes(nowMinutes())}>今</button>}
        {JUMPS.map((j) => (
          <button key={j.name} type="button" onClick={() => scrollToMinutes(j.hours * 60)}>{j.name}</button>
        ))}
      </div>
      {!week && (
        <div className="toolbar days">
          {Array.from({ length: config.guide.days }, (_, i) => (
            <button key={i} type="button" aria-pressed={i === offset} onClick={() => setOffset(i)}>
              {i === 0 ? '今日' : i === 1 ? '明日' : formatDate(addDays(today, i))}
            </button>
          ))}
        </div>
      )}
      {error && <p className="message">番組の情報を取得できません。（{error}）</p>}
      {!columns && !error && <p className="message">読み込んでいます…</p>}
      {columns && (
        <div className="guide-area">
          <button type="button" className="page" aria-label="左へ" onClick={() => page(-1)}>◀</button>
          <div className="guide scroll" ref={scroll} {...drag}>
            <div className="hours">
              <div className="head" />
              <div className="body" style={{ height: 24 * 60 * ppm }}>
                {Array.from({ length: 24 }, (_, i) => (
                  <span key={i} style={{ top: i * 60 * ppm, height: 60 * ppm }}>{(i + 4) % 24}時</span>
                ))}
              </div>
            </div>
            {columns.map((column) => (
              <div className="column" key={column.key}>
                {column.head}
                <div className="body" style={{ height: 24 * 60 * ppm }}>
                  {now >= column.from && now < addDays(column.from, 1) && (
                    <div className="now-line" style={{ top: ((now - column.from) / 60000) * ppm }} />
                  )}
                  {column.blocks.map((block) => {
                    const end = block.program.durationSecond === undefined ? undefined : block.end
                    const state = reserveState(byEvent.get(eventKey(block.program)), end, now)
                    const title = block.program.shortInfo?.event_name ?? ''
                    const major = genre(block.program)
                    return (
                      <button key={`${block.program.eid}-${block.start}`} type="button" className={`program ${state}${major === undefined ? '' : ` genre-${major}`}`}
                        style={{ top: block.top * ppm, height: block.height * ppm }}
                        title={title} onClick={() => open(column.service, block)}>
                        <span>
                          {/* 予約と無効は背景色で分かる。同じ色の2つは、文字で区別する */}
                          {(state === 'partial' || state === 'shortage') && <b>●{stateLabel[state]}　</b>}
                          {formatTime(block.start)} {title}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
          <button type="button" className="page" aria-label="右へ" onClick={() => page(1)}>▶</button>
        </div>
      )}
      {target && <ProgramDialog target={target} reserves={reserves} now={now} onClose={() => setTarget(undefined)} />}
    </>
  )
}
