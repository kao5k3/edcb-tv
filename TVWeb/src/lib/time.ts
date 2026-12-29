// 放送時刻は日本時間で扱う（PC のタイムゾーン設定に左右されないようにする）。
const JST_OFFSET = 9 * 3600 * 1000
const DAY = 24 * 3600 * 1000
/** 番組表の1日は4時始まり */
const DAY_START_HOUR = 4

/**
 * EnumEventInfo の date/hour/interval を作る。
 * API の1日は4時始まりで、0〜3時は前日の 24〜27時として指定する。
 */
export function epgRangeQuery(now: Date, interval: number): string {
  let jst = new Date(now.getTime() + JST_OFFSET)
  let hour = jst.getUTCHours()
  if (hour < DAY_START_HOUR) {
    hour += 24
    jst = new Date(jst.getTime() - DAY)
  }
  const date = `${jst.getUTCFullYear()}-${jst.getUTCMonth() + 1}-${jst.getUTCDate()}`
  return `date=${date}&hour=${hour}&interval=${interval}`
}

/** 指定した時刻を含む「番組表の1日」の始まり（その日の4時） */
export function epgDayStart(now: number): number {
  const shift = JST_OFFSET - DAY_START_HOUR * 3600 * 1000
  return Math.floor((now + shift) / DAY) * DAY - shift
}

export const addDays = (ms: number, days: number) => ms + days * DAY

const clock = new Intl.DateTimeFormat('ja-JP', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Tokyo',
})

const date = new Intl.DateTimeFormat('ja-JP', {
  month: 'numeric',
  day: 'numeric',
  weekday: 'short',
  timeZone: 'Asia/Tokyo',
})

export const formatTime = (ms: number) => clock.format(ms)
export const formatDate = (ms: number) => date.format(ms)
