import { useCallback, useEffect, useState } from 'react'
import { deleteKeyword, getKeywords, searchPrograms, type Keyword } from '../api/edcb'
import { KeywordForm } from '../components/KeywordForm'
import type { AppConfig } from '../config'
import { readCondition, searchParams } from '../lib/keyword'
import type { Reserves } from '../useReserves'

/** 一覧などに出す名前。メモがあればメモ */
const label = (k: Keyword) => k.searchInfo.note || k.searchInfo.andKey

/** 左に登録済みの一覧、右に条件と結果。params は番組表から開いたときの初期値 */
export function KeywordView({ config, reserves, params }: {
  config: AppConfig
  reserves: Reserves
  params: URLSearchParams
}) {
  const [keywords, setKeywords] = useState<Keyword[]>()
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  /** 選んでいる登録内容。undefined なら新規 */
  const [selected, setSelected] = useState<Keyword>()
  /** 新規の入力欄を作り直すための番号。番号 0 だけが番組表からの初期値を使う */
  const [draft, setDraft] = useState(0)
  /** 削除の確認をしている登録内容 */
  const [removing, setRemoving] = useState<Keyword>()
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    getKeywords().then(
      (list) => {
        setKeywords(list)
        setError(undefined)
        // 保存した後は、新しい内容で選び直す
        setSelected((current) => current && list.find((k) => k.dataID === current.dataID))
      },
      (e: Error) => setError(e.message),
    )
  }, [])
  useEffect(load, [load])

  /** 登録内容ごとの、今の条件で見つかる番組の数 */
  const [counts, setCounts] = useState<Record<number, number>>({})
  useEffect(() => {
    let current = true
    // 録画PCに負担をかけないよう、1件ずつ検索する
    void (async () => {
      for (const { dataID, searchInfo } of keywords ?? []) {
        try {
          const found = await searchPrograms(searchParams(readCondition(searchInfo), searchInfo))
          if (!current) return
          setCounts((c) => ({ ...c, [dataID]: found.filter((p) => p.startTime).length }))
        } catch {
          // 数えられないものは空欄のままにする
          if (!current) return
        }
      }
    })()
    return () => {
      current = false
    }
  }, [keywords])

  async function remove(k: Keyword) {
    setBusy(true)
    setNotice(undefined)
    try {
      await deleteKeyword(k.dataID)
      // 表示中の内容を消したときだけ、新規の入力欄に戻す
      if (selected?.dataID === k.dataID) {
        setSelected(undefined)
        setDraft((n) => n + 1)
      }
      setNotice(`「${label(k)}」のキーワード予約を削除しました。`)
      await reserves.reload()
    } catch (e) {
      setNotice(`削除できませんでした。${(e as Error).message}`)
    } finally {
      load()
      setBusy(false)
      setRemoving(undefined)
    }
  }

  return (
    <div className="keyword-layout">
      <aside className="keywords scroll">
        <button type="button" aria-pressed={!selected}
          onClick={() => {
            setSelected(undefined)
            setNotice(undefined)
            setDraft((n) => n + 1)
          }}>
          ＋ 新しいキーワード
        </button>
        <h2>登録済み {keywords && `${keywords.length}件`}</h2>
        {error && <p>取得できません。（{error}）<button type="button" onClick={load}>もう一度</button></p>}
        {keywords?.map((k) => (
          <div key={k.dataID} className="item">
            <button type="button" aria-pressed={selected?.dataID === k.dataID}
              className={k.searchInfo.disableFlag ? 'off' : undefined}
              title={k.searchInfo.andKey}
              onClick={() => {
                setSelected(k)
                setNotice(undefined)
              }}>
              <b className={counts[k.dataID] ? 'count' : 'count none'} aria-label={`見つかった番組 ${counts[k.dataID] ?? '?'}件`}>
                {counts[k.dataID]}
              </b>
              <span>{label(k) || '（キーワードなし）'}</span>
              {k.searchInfo.disableFlag && <small>無効</small>}
            </button>
            <button type="button" className="remove" aria-label={`${label(k)}を削除`} title="削除"
              onClick={() => setRemoving(k)}>
              ×
            </button>
          </div>
        ))}
      </aside>
      <div className="keyword-main">
        {notice && <p className="message result" role="status">{notice}</p>}
        <KeywordForm key={selected ? `id-${selected.dataID}` : `new-${draft}`}
          config={config} reserves={reserves} original={selected}
          params={draft === 0 ? params : new URLSearchParams()}
          onSaved={load} />
      </div>
      {removing && (
        <div className="overlay">
          <div className="dialog" role="dialog" aria-modal="true">
            <h2>「{label(removing)}」のキーワード予約を削除しますか？元に戻せません。</h2>
            <div className="actions">
              <button type="button" className="danger" disabled={busy} onClick={() => remove(removing)}>はい、削除します</button>
              <button type="button" disabled={busy} onClick={() => setRemoving(undefined)}>いいえ</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
