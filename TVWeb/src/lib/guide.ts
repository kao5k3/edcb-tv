import { serviceId, type Program } from '../api/edcb'

/** EnumEventInfo の tab（1=地デジ、3=BS、5=CS） */
export function networkTab(channelId: string): number {
  const onid = Number(channelId.split('-')[0])
  if (onid === 4) return 3
  if (onid === 6 || onid === 7) return 5
  return onid >= 0x7880 && onid <= 0x7fe8 ? 1 : 0
}

/** ジャンルの大分類（0=ニュース … 11=福祉）。分からなければ undefined。 */
export function genre(program: Pick<Program, 'contentInfoList'>): number | undefined {
  // 0x0C〜0x0F は拡張情報や「その他」なので、色を付けない
  return program.contentInfoList?.map((c) => c.content_nibble >> 8).find((major) => major <= 0x0b)
}

export interface Block {
  program: Program
  start: number
  end: number
  /** 表の上端からの分と、高さの分。表の範囲からはみ出す部分は切る */
  top: number
  height: number
}

/** 局ごとに、from から to までの番組の位置を計算する。 */
export function layoutGuide(programs: Program[], from: number, to: number): Map<string, Block[]> {
  const columns = new Map<string, Block[]>()
  const sorted = programs
    .filter((p) => p.startTime)
    .map((program) => ({ program, start: Date.parse(program.startTime!) }))
    .sort((a, b) => a.start - b.start)

  sorted.forEach(({ program, start }) => {
    const id = serviceId(program)
    const column = columns.get(id) ?? []
    columns.set(id, column)
    // 終了が未定の番組は、次の番組が始まるまで（なければ表の終わりまで）とする
    const previous = column[column.length - 1]
    if (previous && previous.program.durationSecond === undefined) {
      previous.end = Math.min(previous.end, start)
      previous.height = Math.max(0, (previous.end - from) / 60000 - previous.top)
    }
    const end = program.durationSecond === undefined ? to : start + program.durationSecond * 1000
    const top = Math.max(start, from)
    const bottom = Math.min(end, to)
    if (bottom <= top) return
    column.push({ program, start, end, top: (top - from) / 60000, height: (bottom - top) / 60000 })
  })
  return columns
}
