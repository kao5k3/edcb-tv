import { useRef, type MouseEvent, type PointerEvent } from 'react'

/** これより小さい動きはクリックとみなす（押すときに手がぶれても番組を開けるように） */
const THRESHOLD = 8

/**
 * マウスのドラッグでスクロールできるようにする。返り値をスクロールする要素に付ける。
 * タッチ操作はブラウザーが元々スクロールするので扱わない。
 */
export function useDragScroll() {
  const dragged = useRef(false)

  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      dragged.current = false
      if (e.pointerType !== 'mouse' || e.button !== 0) return
      const element = e.currentTarget
      const rect = element.getBoundingClientRect()
      // スクロールバーの操作は邪魔しない
      if (e.clientX - rect.left > element.clientWidth || e.clientY - rect.top > element.clientHeight) return

      const start = { x: e.clientX, y: e.clientY, left: element.scrollLeft, top: element.scrollTop }
      const move = (m: globalThis.PointerEvent) => {
        const dx = m.clientX - start.x
        const dy = m.clientY - start.y
        if (!dragged.current && Math.hypot(dx, dy) < THRESHOLD) return
        dragged.current = true
        element.classList.add('dragging')
        element.scrollTo(start.left - dx, start.top - dy)
      }
      const end = () => {
        element.classList.remove('dragging')
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', end)
        window.removeEventListener('pointercancel', end)
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', end)
      window.addEventListener('pointercancel', end)
    },
    // ドラッグして離したときのクリックは、番組を開かない
    onClickCapture(e: MouseEvent) {
      if (dragged.current) {
        e.preventDefault()
        e.stopPropagation()
      }
      dragged.current = false
    },
    // ロゴ画像などのドラッグが始まると、スクロールが途切れる
    onDragStart(e: MouseEvent) {
      e.preventDefault()
    },
  }
}
