import { useEffect, useMemo, useState } from 'react'
import {
  deleteReserve,
  addKeyword, getBatList, getDefaultRecSetting, getKeywords, getServices, saveKeyword, searchPrograms,
  serviceId, setReserveEnabled, type Keyword, type Program, type Reserve,
} from '../api/edcb'
import { ChannelPicker } from '../components/ChannelPicker'
import { ProgramDialog, type Target } from '../components/ProgramDialog'
import type { AppConfig } from '../config'
import { genre, networkTab } from '../lib/guide'
import {
  batName, conditionError, defaultBat, GENRES, KEEP_GENRE, readCondition, searchParams, WEEKDAYS, type Condition,
} from '../lib/keyword'
import { eventKey, isRecording, reserveState, reservesByEvent, stateLabel } from '../lib/reserves'
import { formatDate, formatTime } from '../lib/time'
import { useDebounced } from '../useDebounced'
import { useNow, type Reserves } from '../useReserves'

const STORAGE = 'keyword.services'

/** original があれば登録済みの変更、なければ新規。params は番組表から開いたときの初期値 */
export function KeywordForm({ config, reserves, params, original, onSaved }: {
  config: AppConfig
  reserves: Reserves
  params: URLSearchParams
  original?: Keyword
  onSaved: () => void
}) {
  const now = useNow()
  const [loaded] = useState(() => original && readCondition(original.searchInfo))
  const all = useMemo(() => config.tabs.flatMap((t) => t.channels), [config])

  const [andKey, setAndKey] = useState(loaded?.andKey ?? params.get('key') ?? '')
  const [notWords, setNotWords] = useState(loaded?.notWords ?? '')
  const [noRerun, setNoRerun] = useState(loaded?.noRerun ?? true)
  const [titleOnly, setTitleOnly] = useState(loaded?.titleOnly ?? true)
  const [regExp, setRegExp] = useState(loaded?.regExp ?? false)
  const [keepDates, setKeepDates] = useState(loaded?.keepDates ?? false)
  const [enabled, setEnabled] = useState(!original?.searchInfo.disableFlag)
  const [note, setNote] = useState(original?.searchInfo.note ?? '')
  const [genreChoice, setGenreChoice] = useState(loaded?.genre ?? params.get('genre') ?? '')
  const [services, setServices] = useState<string[]>(() => {
    if (loaded) return loaded.services
    const one = params.get('service')
    if (one) return [one]
    const saved = JSON.parse(localStorage.getItem(STORAGE) ?? 'null') as string[] | null
    // 最初は地デジと BS（CS 以外）
    return saved
      ? all.map((c) => c.id).filter((id) => saved.includes(id))
      : all.map((c) => c.id).filter((id) => networkTab(id) !== 5)
  })
  const [days, setDays] = useState<boolean[]>(() => {
    if (loaded) return loaded.days
    const day = params.get('day')
    return WEEKDAYS.map((_, i) => day === null || Number(day) === i)
  })
  const [useTime, setUseTime] = useState(loaded?.useTime ?? params.has('from'))
  const [from, setFrom] = useState(loaded?.from ?? params.get('from') ?? '19:00')
  const [to, setTo] = useState(loaded?.to ?? params.get('to') ?? '21:00')

  const [picking, setPicking] = useState(false)
  const [names, setNames] = useState<Map<string, string>>(new Map())
  const [bats, setBats] = useState<string[]>([])
  /** 自分で選んだバッチ。選ぶまではジャンルで決める */
  const [chosenBat, setChosenBat] = useState<string>()
  const [result, setResult] = useState<{ key: string; list: Program[] }>()
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [searchAgain, setSearchAgain] = useState(0)
  const [target, setTarget] = useState<Target>()

  useEffect(() => {
    getServices().then((list) => setNames(new Map(list.map((s) => [serviceId(s), s.service_name]))), () => {})
    getBatList().then(setBats, (e: Error) => setMessage(e.message))
  }, [])
  const nameOf = (id: string) => names.get(id) ?? all.find((c) => c.id === id)?.name ?? id

  // 文字の入力は、手を止めてから検索する
  const typedKey = useDebounced(andKey, 500)
  const typedNot = useDebounced(notWords, 500)
  const condition: Condition = {
    andKey: typedKey, notWords: typedNot, noRerun, titleOnly, regExp, services, days, useTime, from, to,
    notRaw: loaded?.notRaw, keepDates, genre: genreChoice,
  }
  const invalid = conditionError(condition, original?.searchInfo.andKey)
  const query = invalid ? '' : searchParams(condition, original?.searchInfo).toString()

  useEffect(() => {
    setMessage(undefined)
    setConfirming(false)
    setError(undefined)
    if (!query) return
    // 条件を変えた後に、前の検索の結果で上書きしない
    let current = true
    searchPrograms(new URLSearchParams(query)).then(
      (list) => current && setResult({ key: query, list }),
      (e: Error) => current && setError(e.message),
    )
    return () => {
      current = false
    }
  }, [query, searchAgain])

  const found = result && result.key === query ? result.list : undefined
  const list = useMemo(
    () =>
      (found ?? [])
        .filter((p) => p.startTime)
        .map((p) => ({ p, start: Date.parse(p.startTime!) }))
        .sort((a, b) => a.start - b.start),
    [found],
  )
  const byEvent = useMemo(() => reservesByEvent(reserves.reserves ?? []), [reserves.reserves])

  const fromGuide = params.get('genre')
  const autoName = defaultBat(fromGuide !== null ? [Number(fromGuide)] : list.map(({ p }) => genre(p)), config.keyword)
  const sameName = (name: string) => bats.find((b) => batName(b).toLowerCase() === name.toLowerCase())
  // 登録済みは、今のバッチをそのまま選んでおく（一覧にない指定も残す）
  const current = original?.recSetting.batFilePath
  const bat = chosenBat ?? (current !== undefined ? (sameName(batName(current)) ?? current) : (sameName(autoName) ?? ''))
  /** 入力中（まだ検索していない）の間は登録できない */
  const settled = typedKey === andKey && typedNot === notWords
  const canRegister = settled && !!found && (!!bat || !!original) && !busy

  async function register() {
    setBusy(true)
    setMessage(undefined)
    try {
      const key = typedKey.trim()
      const same = (await getKeywords()).some(
        (k) => k.dataID !== original?.dataID && k.searchInfo.andKey === key && k.searchInfo.regExpFlag === regExp,
      )
      if (same && !original) setMessage('同じキーワードがすでに登録されています。')
      else {
        const body = searchParams(condition, original?.searchInfo)
        // メモは検索に関係ないので、保存するときに入れる（空にすると消える）
        body.set('note', note.trim())
        if (!enabled) body.set('disableFlag', '1')
        if (original) {
          await saveKeyword(original.dataID, body, original.recSetting, chosenBat ?? original.recSetting.batFilePath)
        } else await addKeyword(body, await getDefaultRecSetting(), bat)
        // 予約が作られるまで少しかかる
        await new Promise((resolve) => setTimeout(resolve, 2000))
        await reserves.reload()
        setMessage(original ? '変更を保存しました。' : `「${key}」のキーワード予約を${enabled ? '' : '無効の状態で'}登録しました。`)
        onSaved()
      }
    } catch (e) {
      setMessage(`${original ? '保存' : '登録'}できませんでした。${(e as Error).message}`)
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }

  // 予約一覧のラベルと同じく、押すたびに有効と無効を切り替える。録画中は予約を削除して止める
  async function toggle(r: Reserve) {
    const recording = isRecording(r, Date.now())
    setBusy(true)
    setMessage(undefined)
    try {
      if (recording) await deleteReserve(r.reserveID)
      else await setReserveEnabled(r.reserveID, !r.recSetting.recEnabled)
    } catch (e) {
      setMessage(`「${r.title}」${recording ? 'の予約を削除' : 'を変更'}できませんでした。${(e as Error).message}`)
    } finally {
      await reserves.reload()
      setBusy(false)
    }
  }

  const check = (label: string, checked: boolean, set: (on: boolean) => void) => (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => set(e.target.checked)} />
      {label}
    </label>
  )
  const selectedCount = (i: number) => config.tabs[i].channels.filter((c) => services.includes(c.id)).length

  return (
    <div className="scroll keyword">
      <div className="conditions">
        <div className="line">
          {check('このキーワード予約を有効にする', enabled, setEnabled)}
          <span className="space" />
          <button type="button" className="primary" disabled={!canRegister} onClick={() => setConfirming(true)}>
            {original ? '変更を保存' : 'このキーワードで予約する'}
          </button>
        </div>
        <div className="line">
          <label className="field wide">
            キーワード
            <input type="text" value={andKey} onChange={(e) => setAndKey(e.target.value)} />
          </label>
          <button type="button" className="toggle" aria-pressed={regExp} onClick={() => setRegExp(!regExp)}>
            正規表現 {regExp ? 'ON' : 'OFF'}
          </button>
        </div>
        <div className="line">
          <label className="field">
            NGワード
            <input type="text" value={notWords} onChange={(e) => setNotWords(e.target.value)} />
          </label>
          <label className="field">
            ジャンル
            <select value={genreChoice} onChange={(e) => setGenreChoice(e.target.value)}>
              <option value="">指定なし</option>
              {loaded?.genre === KEEP_GENRE && <option value={KEEP_GENRE}>E3 で指定した内容</option>}
              {GENRES.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </label>
          <label className="field memo">
            メモ
            <input type="text" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>
        <div className="line">
          {check('再放送を除く', noRerun, setNoRerun)}
          {check('番組名だけで検索', titleOnly, setTitleOnly)}
          <span>放送局</span>
          <button type="button" onClick={() => setPicking(true)}>
            {services.length === 1
              ? nameOf(services[0])
              : config.tabs.map((t, i) => (selectedCount(i) ? `${t.name} ${selectedCount(i)}局` : '')).filter(Boolean).join('・')
                || 'なし'}
            {'　▶ 選ぶ'}
          </button>
        </div>
        {keepDates ? (
          <div className="line">
            <span>曜日・時間帯</span>
            <span className="note">この画面では表せない指定があります（そのまま残ります）</span>
            <button type="button" onClick={() => setKeepDates(false)}>指定し直す</button>
          </div>
        ) : (
          <>
            <div className="line">
              <span>曜日</span>
              {WEEKDAYS.map((name, i) => (
                <span key={name}>{check(name, days[i], (on) => setDays(days.map((d, j) => (j === i ? on : d))))}</span>
              ))}
            </div>
            <div className="line">
              <span>時間帯</span>
              {check('指定しない', !useTime, (on) => setUseTime(!on))}
              {useTime && (
                <>
                  <input type="time" aria-label="開始" value={from} onChange={(e) => setFrom(e.target.value)} />
                  〜
                  <input type="time" aria-label="終了" value={to} onChange={(e) => setTo(e.target.value)} />
                  <span className="note">番組の開始時刻で選びます</span>
                </>
              )}
            </div>
          </>
        )}
      </div>

      <div className="line register">
        <strong>
          {invalid ?? (error ? `検索できません。（${error}）` : found ? `見つかった番組 ${list.length}件` : '検索しています…')}
        </strong>
        <span className="space" />
        <label className="field">
          録画後のバッチ
          <select value={bat} onChange={(e) => setChosenBat(e.target.value)}>
            {!bat && <option value="">（なし）</option>}
            {bat && !bats.includes(bat) && <option value={bat}>{batName(bat)}</option>}
            {bats.map((b) => <option key={b} value={b}>{batName(b)}</option>)}
          </select>
        </label>
      </div>
      {message && <p className="message result" role="status">{message}</p>}

      <ul className="reserves recorded">
        {list.map(({ p, start }) => {
          const end = p.durationSecond === undefined ? undefined : start + p.durationSecond * 1000
          const reserve = byEvent.get(eventKey(p))
          const recording = !!reserve && isRecording(reserve, now)
          const state = reserveState(reserve, end, now)
          const title = p.shortInfo?.event_name ?? ''
          const station = nameOf(serviceId(p))
          return (
            <li key={`${eventKey(p)}-${start}`}>
              {reserve && stateLabel[state] ? (
                <button type="button" className={`badge ${recording ? 'recording' : state}`} disabled={busy}
                  title={recording ? '押すと予約を削除して録画を止めます' : reserve.recSetting.recEnabled ? '押すと「無効」にします' : '押すと録画予約にします'}
                  onClick={() => toggle(reserve)}>
                  {recording ? '録画中' : stateLabel[state]}
                </button>
              ) : (
                <span className="badge" />
              )}
              <button type="button" className="row"
                onClick={() => setTarget({
                  ...p, title, station, start, end, fromSearch: true,
                  detail: [p.shortInfo?.text_char, p.extInfo?.text_char].filter(Boolean).join('\n\n'),
                })}>
                <span className="when">{formatDate(start)} {formatTime(start)} 〜 {end !== undefined && formatTime(end)}</span>
                <span className="station">{station}</span>
                <span className="title">{title}</span>
              </button>
            </li>
          )
        })}
      </ul>

      {confirming && found && (
        <div className="overlay">
          <div className="dialog" role="dialog" aria-modal="true">
            <h2>
              {original ? '変更を保存しますか？'
                : enabled ? `今の ${list.length}件と、今後の放送を予約します。よいですか？`
                  : '無効の状態で登録します（予約はされません）。よいですか？'}
            </h2>
            <div className="actions">
              <button type="button" className="primary" disabled={!canRegister} onClick={register}>
                {original ? 'はい、保存します' : enabled ? 'はい、予約します' : 'はい、登録します'}
              </button>
              <button type="button" disabled={busy} onClick={() => setConfirming(false)}>いいえ</button>
            </div>
          </div>
        </div>
      )}
      {picking && (
        <ChannelPicker config={config} selected={services} names={nameOf}
          onDone={(ids) => {
            // 設定ファイルにない局（選ぶ画面に出ない局）は、そのまま残す
            setServices([...ids, ...services.filter((id) => !all.some((c) => c.id === id))])
            // 覚えるのは、新しく登録するときの選び方だけ
            if (!original) localStorage.setItem(STORAGE, JSON.stringify(ids))
            setPicking(false)
            setSearchAgain((n) => n + 1)
          }} />
      )}
      {target && <ProgramDialog target={target} reserves={reserves} now={now} onClose={() => setTarget(undefined)} />}
    </div>
  )
}
