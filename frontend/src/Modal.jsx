import { useLayoutEffect, useRef } from 'react'

export default function Modal({ title, onDismiss, children }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const previous = document.activeElement
    const dialog = ref.current
    if (dialog.showModal) dialog.showModal()
    else dialog.open = true
    dialog.querySelector('input, button')?.focus()
    return () => {
      dialog.close?.()
      previous?.focus()
    }
  }, [])

  return (
    <dialog ref={ref} aria-label={title} className="modal"
      onCancel={(e) => { e.preventDefault(); onDismiss() }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onDismiss()
        }
      }}
    >
      {children}
    </dialog>
  )
}
