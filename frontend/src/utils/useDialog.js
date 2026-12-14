import { useEffect } from 'react'

// Modal a11y: Escape closes, Tab stays inside, focus returns to the opener on close.
export function useDialog(ref, onClose) {
  useEffect(() => {
    const opener = document.activeElement
    const el = ref.current
    if (el && !el.contains(document.activeElement)) el.querySelector('input,select,textarea,button')?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      else if (e.key === 'Tab' && el) {
        const f = [...el.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
        if (!f.length) return
        const first = f[0], last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); opener?.focus?.() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
}
