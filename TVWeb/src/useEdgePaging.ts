import { useEffect, useRef, type PointerEvent } from 'react'

/** 端とみなす幅（px）。右端は縦のスクロールバーより少し広くする */
const EDGE = 24
/** 端に来てから切り替わるまでと、そのまま置いたときの間隔（ms） */
const DELAY = 300
const REPEAT = 1200

/**
 * マウスを要素の左端か右端に置くと turn(-1 か 1) を呼び、置いたままなら繰り返す。
 * 返り値を、端を調べる要素に付ける。
 */
export function useEdgePaging(turn: (direction: number) => void) {
  const state = useRef<{ direction: number; timer?: number }>({ direction: 0 })

  const move = (direction: number) => {
    if (direction === state.current.direction) return
    clearTimeout(state.current.timer)
    state.current = { direction }
    if (!direction) return
    const wait = (ms: number) => {
      state.current.timer = window.setTimeout(() => {
        turn(direction)
        wait(REPEAT)
      }, ms)
    }
    wait(DELAY)
  }
  useEffect(() => () => clearTimeout(state.current.timer), [])

  return {
    onPointerMove(e: PointerEvent<HTMLElement>) {
      if (e.pointerType !== 'mouse') return
      const rect = e.currentTarget.getBoundingClientRect()
      // ボタンを押している間（ドラッグやスクロールバーの操作）は切り替えない
      move(e.buttons ? 0 : e.clientX < rect.left + EDGE ? -1 : e.clientX >= rect.right - EDGE ? 1 : 0)
    },
    onPointerDown: () => move(0),
    onPointerLeave: () => move(0),
  }
}
