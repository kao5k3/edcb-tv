import { ArrowLeft, Folder, Play } from 'lucide-react'
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { getLibrary } from '../api/edcb'
import { fileUrl } from '../lib/launcher'
import { joinPath, libraryHref, parentPath, sortEntries, startPath, type Entry, type Order } from '../lib/library'
import { formatDate } from '../lib/time'

/** ボタンは組ごとに1つ。選んでいるボタンをもう一度押すと、逆の順になる */
const ORDERS: { id: Order; name: string }[][] = [
  [{ id: 'new', name: '新しい順' }, { id: 'old', name: '古い順' }],
  [{ id: 'name', name: '名前順' }, { id: 'nameDesc', name: '名前逆順' }],
]

/**
 * 録画PCの動画フォルダをたどって再生する。path は起点からの相対（区切りは /）。
 * null はメニューから開いたときで、一番上を読んでから最初に表示するフォルダへ移る。
 */
export function LibraryView({ path: requested }: { path: string | null }) {
  const path = requested ?? ''
  const [order, setOrder] = useState<Order>('new')
  const [loaded, setLoaded] = useState<{ path: string; entries?: Entry[]; error?: string }>()
  const [retry, setRetry] = useState(0)
  const scroll = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // 別のフォルダに移った後で、前のフォルダの結果を表示しない
    let current = true
    setLoaded(undefined)
    scroll.current?.scrollTo(0, 0)
    getLibrary(path).then(
      (entries) => {
        if (!current) return
        const start = requested === null ? startPath(entries) : ''
        // 履歴には残さない（ブラウザの「戻る」で、また同じ場所へ飛ばされないように）
        if (start) location.replace(libraryHref(start))
        else setLoaded({ path, entries })
      },
      (e: Error) => current && setLoaded({ path, error: e.message }),
    )
    return () => { current = false }
  }, [requested, path, retry])

  const reload = useCallback(() => setRetry((n) => n + 1), [])
  const here = loaded?.path === path ? loaded : undefined
  const entries = here?.entries && sortEntries(here.entries, order)
  const folders = entries?.filter((e) => e.dir) ?? []
  const files = entries?.filter((e) => !e.dir) ?? []
  const parts = path ? path.split('/') : []

  return (
    <>
      <div className="toolbar">
        <button type="button" disabled={!path} onClick={() => { location.hash = libraryHref(parentPath(path)) }}>
          <ArrowLeft aria-hidden />もどる
        </button>
        <h2 className="breadcrumb">
          {parts.length === 0 ? 'ライブラリ' : <a href={libraryHref('')}>ライブラリ</a>}
          {parts.map((part, i) => (
            <Fragment key={i}>
              {' › '}
              {/* 今いる場所は、押しても同じなのでリンクにしない */}
              {i === parts.length - 1
                ? <span aria-current="page">{part}</span>
                : <a href={libraryHref(parts.slice(0, i + 1).join('/'))}>{part}</a>}
            </Fragment>
          ))}
        </h2>
        <span className="space" />
        {ORDERS.map(([first, reverse]) => {
          const shown = order === reverse.id ? reverse : first
          return (
            <button key={first.id} type="button" className="order" aria-pressed={order === shown.id}
              onClick={() => setOrder(order === first.id ? reverse.id : first.id)}>{shown.name}</button>
          )
        })}
      </div>
      <div className="scroll" ref={scroll}>
        {here?.error && (
          <p className="message">
            一覧を取得できません。録画PCの電源を確認してください。（{here.error}）
            <button type="button" onClick={reload}>もう一度</button>
          </p>
        )}
        {!here && <p className="message">読み込んでいます…</p>}
        {entries && entries.length === 0 && <p className="message">動画はありません。</p>}
        {folders.length > 0 && (
          <ul className="folders">
            {folders.map((e) => (
              <li key={e.name}>
                <a href={libraryHref(joinPath(path, e.name))}><Folder aria-hidden />{e.name}</a>
              </li>
            ))}
          </ul>
        )}
        <ul className="files">
          {files.map((e) => (
            <li key={e.name}>
              <a href={fileUrl(joinPath(path, e.name))}>
                <Play aria-hidden />
                <span className="title">{e.name.replace(/\.[^.]*$/, '')}</span>
                <span className="when">{new Date(e.time * 1000).getFullYear()}年 {formatDate(e.time * 1000)}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}
