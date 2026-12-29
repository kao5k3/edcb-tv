export interface Entry {
  name: string
  dir: boolean
  /** 更新日時（1970年からの秒） */
  time: number
}

export type Order = 'new' | 'name'

/** 「#9」の次が「#10」になるように、数字は数として比べる */
const collator = new Intl.Collator('ja', { numeric: true })

/** 新しい順で、時刻が同じものは名前順。フォルダもファイルも同じ並べ方にする */
export function sortEntries(entries: Entry[], order: Order): Entry[] {
  return [...entries].sort((a, b) => (order === 'new' ? b.time - a.time : 0) || collator.compare(a.name, b.name))
}

export const joinPath = (folder: string, name: string) => (folder ? `${folder}/${name}` : name)

export const parentPath = (path: string) => path.split('/').slice(0, -1).join('/')

export const libraryHref = (path: string) => (path ? `#library?${new URLSearchParams({ path })}` : '#library')
