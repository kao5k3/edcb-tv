import { useCallback, useEffect, useState } from 'react'
import { getReserves, type Reserve } from './api/edcb'

/** 番組表と予約一覧で使う、録画PCの予約の一覧。 */
export function useReserves(refreshMinutes: number) {
  const [reserves, setReserves] = useState<Reserve[]>()
  const [error, setError] = useState<string>()

  const reload = useCallback(async () => {
    try {
      const list = await getReserves()
      setReserves(list)
      setError(undefined)
      return list
    } catch (e) {
      setError((e as Error).message)
      return undefined
    }
  }, [])

  useEffect(() => {
    void reload()
    const timer = setInterval(reload, refreshMinutes * 60000)
    return () => clearInterval(timer)
  }, [reload, refreshMinutes])

  return { reserves, error, reload }
}

export type Reserves = ReturnType<typeof useReserves>

/** 現在時刻。interval ミリ秒ごとに更新する。 */
export function useNow(interval = 15000) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), interval)
    return () => clearInterval(timer)
  }, [interval])
  return now
}
