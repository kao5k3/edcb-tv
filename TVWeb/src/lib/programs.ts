import { serviceId, type Program } from '../api/edcb'

export interface OnAir {
  title: string
  start: number
  /** 終了時刻が未定の番組では undefined */
  end?: number
}

/** サービスごとの放送中の番組を返す。 */
export function pickOnAir(programs: Program[], now: number): Map<string, OnAir> {
  const latest = new Map<string, { program: Program; start: number }>()
  for (const program of programs) {
    if (!program.startTime) continue
    const start = Date.parse(program.startTime)
    if (!(start <= now)) continue
    const id = serviceId(program)
    const known = latest.get(id)
    if (!known || start > known.start) latest.set(id, { program, start })
  }

  const result = new Map<string, OnAir>()
  for (const [id, { program, start }] of latest) {
    const end = program.durationSecond === undefined ? undefined : start + program.durationSecond * 1000
    if (end !== undefined && end <= now) continue
    result.set(id, { title: program.shortInfo?.event_name ?? '', start, end })
  }
  return result
}
