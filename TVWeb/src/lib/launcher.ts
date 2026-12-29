// 再生PCの TVLauncher を呼ぶリンク。形は TVLauncher/src/Request.cs と合わせる。
import type { ServiceKey } from '../api/edcb'

/** 録画結果の番号だけを渡す。ファイルの場所は TVLauncher が録画PCに問い合わせる */
export const playUrl = (id: number) => `tvlauncher://play/${id}`

export const sleepUrl = 'tvlauncher://sleep'

/** 録画PCの動画フォルダからの相対パスを渡す。TVLauncher はそのフォルダの中の動画だけを開く */
export const fileUrl = (path: string) => `tvlauncher://file/${encodeURIComponent(path)}`

export const liveUrl = (s: ServiceKey) => `tvlauncher://live/${s.onid}/${s.tsid}/${s.sid}`
