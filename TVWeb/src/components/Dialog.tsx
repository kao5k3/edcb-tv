import { useEffect, type ReactNode } from 'react'

/**
 * 画面の手前に出す枠。
 * 背景や Esc で閉じるのは、onBackdrop や onEscape を渡したときだけ（確認や入力の途中で、誤って閉じないようにする）
 */
export function Dialog({ role = 'dialog', className, onBackdrop, onEscape, children }: {
  role?: 'dialog' | 'alertdialog'
  className?: string
  onBackdrop?: () => void
  onEscape?: () => void
  children: ReactNode
}) {
  useEffect(() => {
    if (!onEscape) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onEscape()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onEscape])

  return (
    <div className="overlay" onClick={onBackdrop}>
      <div className={className ? `dialog ${className}` : 'dialog'} role={role} aria-modal="true"
        onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  )
}
