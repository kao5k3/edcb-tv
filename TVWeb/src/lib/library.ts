export interface Entry {
  name: string
  dir: boolean
  /** 更新日時（1970年からの秒） */
  time: number
}

export type Order = 'new' | 'old' | 'name' | 'nameDesc'

/** 「#9」の次が「#10」になるように、数字は数として比べる */
const collator = new Intl.Collator('ja', { numeric: true })

/** 新しい順と古い順で、時刻が同じものは名前順。フォルダもファイルも同じ並べ方にする */
export function sortEntries(entries: Entry[], order: Order): Entry[] {
  const byTime = { new: -1, old: 1, name: 0, nameDesc: 0 }[order]
  const byName = order === 'nameDesc' ? -1 : 1
  return [...entries].sort((a, b) => byTime * (a.time - b.time) || byName * collator.compare(a.name, b.name))
}

export const joinPath = (folder: string, name: string) => (folder ? `${folder}/${name}` : name)

export const parentPath = (path: string) => path.split('/').slice(0, -1).join('/')

/** path が空でも付ける。何も付かない '#library'（メニューから開いたとき）と区別するため */
export const libraryHref = (path: string) => `#library?${new URLSearchParams({ path })}`

const START_FOLDER = 'テレビ'

/** メニューから開いたときに表示するフォルダ。一番上に「テレビ」がなければ一番上のまま */
export const startPath = (top: Entry[]) => (top.some((e) => e.dir && e.name === START_FOLDER) ? START_FOLDER : '')
