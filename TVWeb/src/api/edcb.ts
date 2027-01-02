import type { Entry } from '../lib/library'
// EDCB（EMWUI の api/）との通信はここに集める。キーワード予約もここに追加する。
const API = '../api/'

export interface ServiceKey {
  onid: number
  tsid: number
  sid: number
}

export interface Service extends ServiceKey {
  service_name: string
}

export interface Program extends ServiceKey {
  eid: number
  startTime?: string
  durationSecond?: number
  shortInfo?: { event_name: string; text_char: string }
  extInfo?: { text_char: string }
  /** content_nibble の上位8ビットが大分類 */
  contentInfoList?: { content_nibble: number }[]
}

export interface Reserve extends ServiceKey {
  reserveID: number
  eid: number
  title: string
  stationName: string
  startTime: string
  durationSecond: number
  /** 自動予約で入ったものは "EPG自動予約..." で始まる */
  comment: string
  /** 0=問題なし、1=一部だけ録画、2=チューナー不足 */
  overlapMode: number
  recSetting: { recEnabled: boolean }
}

export const serviceId = (s: ServiceKey) => `${s.onid}-${s.tsid}-${s.sid}`

export const logoUrl = (s: ServiceKey) => `${API}logo?onid=${s.onid}&sid=${s.sid}`

async function request(path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(API + path, { cache: 'no-store', signal: AbortSignal.timeout(20000), ...init })
  if (!res.ok) throw new Error(`録画PCの応答が異常です (${res.status})`)
  return res.json()
}

const errorText = (body: unknown) => {
  const err = (body as { err?: string | string[] }).err
  return Array.isArray(err) ? err.join(' ') : (err ?? '録画PCの応答が異常です')
}

async function getList<T>(path: string): Promise<T[]> {
  const body = await request(path)
  if (!Array.isArray(body)) throw new Error(errorText(body))
  return body as T[]
}

export const getServices = () => getList<Service>('EnumService?json=1')

/** tab は放送の種類（lib/guide.ts の networkTab）。0 はすべて。 */
export const getPrograms = (rangeQuery: string, tab = 0) =>
  getList<Program>(`EnumEventInfo?json=1&tab=${tab}&${rangeQuery}`)

/** 1局だけの番組 */
export const getServicePrograms = (id: string, rangeQuery: string) =>
  getList<Program>(`EnumEventInfo?json=1&id=${id}&${rangeQuery}`)

/** 番組の説明。番組情報がないときは空 */
export async function getProgramDetail(p: ServiceKey & { eid: number }): Promise<string> {
  // 1件だけを指定すると、配列ではなく番組そのものが返る
  const body = (await request(`EnumEventInfo?json=1&id=${serviceId(p)}-${p.eid}`)) as Program & { err?: string }
  if (body.err) throw new Error(errorText(body))
  return programDetail(body)
}

export const programDetail = (p: Pick<Program, 'shortInfo' | 'extInfo'>) =>
  [p.shortInfo?.text_char, p.extInfo?.text_char].filter(Boolean).join('\n\n')

export const getReserves = () => getList<Reserve>('EnumReserveInfo?json=1')

export interface Recorded extends ServiceKey {
  id: number
  title: string
  serviceName: string
  startTime: string
  durationSecond: number
  /** 1=最後まで録画できた */
  recStatus: number
  comment: string
  /** ファイルができなかったときは空 */
  recFilePath: string
}

/** 録画結果（新しい順） */
export const getRecorded = () => getList<Recorded>('EnumRecInfo?json=1')

/** 録画結果を削除する。withFile なら録画ファイルも消す（元に戻せない） */
export async function deleteRecorded(id: number, withFile: boolean): Promise<void> {
  // recdel.lua は、この画面と同じ場所に置いた自前のスクリプト
  const body = new URLSearchParams({ id: String(id), file: withFile ? '1' : '0', ctok: await token('recdel.lua') })
  const res = await fetch('./recdel.lua', { method: 'POST', body })
  const result = (await res.json().catch(() => undefined)) as { success?: string; err?: string } | undefined
  if (!result?.success) throw new Error(result?.err ?? `録画PCの応答が異常です (${res.status})`)
}

/** .ts がなく代わりの .mp4 があれば、そのパス。確認できないときは undefined */
async function getMp4Path(id: number): Promise<string | undefined> {
  try {
    const res = await fetch(`./recfile.lua?id=${id}`, { cache: 'no-store', signal: AbortSignal.timeout(20000) })
    return ((await res.json()) as { path?: string }).path || undefined
  } catch {
    return undefined
  }
}

/** 1件の番組の説明と、録画ファイルが今あるか。mp4Path は .ts の代わりに再生するファイル */
export async function getRecordedInfo(id: number): Promise<{ info: string; hasFile: boolean; mp4Path?: string }> {
  const body = (await request(`EnumRecInfo?json=1&id=${id}`)) as { programInfo?: string; meta?: unknown; err?: string }
  if (body.err) throw new Error(body.err)
  // meta は、録画PCがファイルを開けたときだけ付く
  const mp4Path = body.meta === undefined ? await getMp4Path(id) : undefined
  return { info: body.programInfo ?? '', hasFile: body.meta !== undefined || !!mp4Path, mp4Path }
}

/** EDCB の録画設定。プリセットの内容をそのまま登録に使う */
export interface RecSetting {
  recEnabled: boolean
  recMode: number
  noRecMode?: number
  priority: number
  tuijyuuFlag: boolean
  pittariFlag: boolean
  rebootFlag: boolean
  continueRecFlag: boolean
  suspendMode: number
  serviceMode: number
  tunerID: number
  partialRecFlag: number
  startMargin?: number
  endMargin?: number
  batFilePath: string
  batFileTag?: string
  recFolderList: RecFolder[]
  partialRecFolder: RecFolder[]
}

export interface RecFolder {
  recFolder: string
  writePlugIn: string
  recNamePlugIn: string
  recNameOp?: string
}

export interface DateInfo {
  startDayOfWeek: number
  startHour: number
  startMin: number
  endDayOfWeek: number
  endHour: number
  endMin: number
}

/** キーワード予約の検索条件。画面にない項目も、変更するときはそのまま送り返す */
export interface SearchInfo {
  andKey: string
  notKey: string
  note?: string
  disableFlag: boolean
  caseFlag: boolean
  regExpFlag: boolean
  titleOnlyFlag: boolean
  aimaiFlag: boolean
  notContetFlag: boolean
  notDateFlag: boolean
  freeCAFlag: number
  chkRecEnd: boolean
  chkRecDay: number
  chkRecNoService: boolean
  chkDurationMin: number
  chkDurationMax: number
  contentList: { content_nibble: number; user_nibble?: number }[]
  serviceList: ServiceKey[]
  dateList: DateInfo[]
}

export interface Keyword {
  dataID: number
  searchInfo: SearchInfo
  recSetting: RecSetting
}

export const getKeywords = () => getList<Keyword>('EnumAutoAdd?json=1')

/** 録画後に実行できるバッチのフルパス */
export async function getBatList(): Promise<string[]> {
  const res = await fetch('./batlist.lua', { cache: 'no-store', signal: AbortSignal.timeout(20000) })
  if (!res.ok) throw new Error(`バッチの一覧を取得できません (${res.status})`)
  return (await res.json()) as string[]
}

/** EDCB の標準（ID 0）の録画設定 */
export async function getDefaultRecSetting(): Promise<RecSetting> {
  const presets = await getList<{ id: number; recSetting: RecSetting }>('EnumRecPreset?json=1')
  const preset = presets.find((p) => p.id === 0)
  if (!preset) throw new Error('録画の標準設定がありません')
  return preset.recSetting
}

async function token(name: string): Promise<string> {
  const body = (await request(`Common?json=1&ctok=${name}`)) as Record<string, string>
  if (!body[name]) throw new Error('録画PCの応答が異常です')
  return body[name]
}

/** 条件に合う、これからの番組を探す。何も書き換えない（POST なのでトークンは必要） */
export async function searchPrograms(condition: URLSearchParams): Promise<Program[]> {
  const body = new URLSearchParams(condition)
  body.set('ctok', await token('searchevent'))
  const result = await request('SearchEvent?json=1', { method: 'POST', body })
  if (!Array.isArray(result)) throw new Error(errorText(result))
  return result as Program[]
}

// ここから下は録画PCの内容を書き換える。EDCB が確認用のトークン(ctok)を要求する。
async function reserveToken(): Promise<string> {
  const body = (await request('Common?json=1&ctok=setreserve')) as { setreserve?: string }
  if (!body.setreserve) throw new Error('録画PCの応答が異常です')
  return body.setreserve
}

async function write(path: string, init?: RequestInit): Promise<void> {
  const body = await request(path, init)
  if (!(body as { success?: string }).success) throw new Error(errorText(body))
}

/** 録画設定を SetAutoAdd が読む形にする。オンのフラグは 1 を送り、オフは送らない */
export function recSettingParams(body: URLSearchParams, s: RecSetting, batFilePath: string): void {
  const set = (name: string, value: number | string) => body.set(name, String(value))
  // 録画しない設定は、recEnabled を送らないことで保つ
  if (s.recEnabled) set('recEnabled', 1)
  set('recMode', s.recEnabled ? s.recMode : (s.noRecMode ?? 1))
  set('priority', s.priority)
  set('suspendMode', s.suspendMode)
  set('tunerID', s.tunerID)
  set('partialRecFlag', s.partialRecFlag)
  for (const name of ['tuijyuuFlag', 'pittariFlag', 'rebootFlag', 'continueRecFlag'] as const) if (s[name]) set(name, 1)
  // serviceMode: 0 は「EDCB の基本設定を使う」
  if (s.serviceMode === 0) set('serviceMode', 1)
  else {
    set('serviceMode', 0)
    set('serviceMode_1', s.serviceMode & 16 ? 1 : 0)
    set('serviceMode_2', s.serviceMode & 32 ? 1 : 0)
  }
  if (s.startMargin === undefined || s.endMargin === undefined) set('useDefMarginFlag', 1)
  else {
    set('startMargin', s.startMargin)
    set('endMargin', s.endMargin)
  }
  set('batFilePath', batFilePath)
  set('batFileTag', s.batFileTag ?? '')
  const folders = (list: RecFolder[], prefix: string, writer: string) => {
    for (const f of list) {
      body.append(`${prefix}Folder`, f.recFolder)
      body.append(writer, f.writePlugIn)
      body.append(`${prefix}NamePlugIn`, f.recNamePlugIn)
      body.append(`${prefix}Name`, f.recNameOp ?? '')
    }
  }
  folders(s.recFolderList, 'rec', 'writePlugIn')
  folders(s.partialRecFolder, 'partialrec', 'partialwritePlugIn')
}

/** EDCB の標準の録画設定で予約する。 */
export async function addReserve(p: ServiceKey & { eid: number }): Promise<void> {
  const query = new URLSearchParams({
    json: '1',
    oneclick: '1',
    id: `${serviceId(p)}-${p.eid}`,
    ctok: await reserveToken(),
  })
  await write(`SetReserve?${query}`)
}

/** キーワード予約（EPG自動予約）を新しく登録する */
export async function addKeyword(condition: URLSearchParams, setting: RecSetting, batFilePath: string): Promise<void> {
  await saveKeyword(0, condition, setting, batFilePath)
}

/** dataID が 0 なら追加、ほかは変更 */
export async function saveKeyword(
  dataID: number, condition: URLSearchParams, setting: RecSetting, batFilePath: string,
): Promise<void> {
  const body = new URLSearchParams(condition)
  recSettingParams(body, setting, batFilePath)
  body.set('addchg', '1')
  body.set('ctok', await token('setautoadd'))
  await write(`SetAutoAdd?json=1&id=${dataID}`, { method: 'POST', body })
}

export async function deleteKeyword(dataID: number): Promise<void> {
  const body = new URLSearchParams({ del: '1', ctok: await token('setautoadd') })
  await write(`SetAutoAdd?json=1&id=${dataID}`, { method: 'POST', body })
}

export async function deleteReserve(reserveID: number): Promise<void> {
  const body = new URLSearchParams({ del: '1', ctok: await reserveToken() })
  await write(`SetReserve?json=1&id=${reserveID}`, { method: 'POST', body })
}

export async function setReserveEnabled(reserveID: number, enabled: boolean): Promise<void> {
  const query = new URLSearchParams({
    json: '1',
    id: String(reserveID),
    toggle: enabled ? '1' : '0',
    ctok: await reserveToken(),
  })
  await write(`SetReserve?${query}`)
}

/** 動画フォルダの中の、1つのフォルダの中身。path は起点からの相対 */
export async function getLibrary(path: string): Promise<Entry[]> {
  const res = await fetch(`./library.lua?${new URLSearchParams({ path })}`, { cache: 'no-store' })
  const body = await res.json().catch(() => undefined)
  if (!res.ok || !Array.isArray(body)) throw new Error(body?.error ?? `録画PCの応答が異常です (${res.status})`)
  return body
}
