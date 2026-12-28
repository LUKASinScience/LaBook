// Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
// App-wide accessibility for markup the components share: labels tied to their field, dialog roles, focus into and back out of dialogs.
// shortcut: works on the rendered DOM, so new forms are covered without edits; replace it with a shared <Field> component if forms are reworked.
let uid = 0
const CONTROL = 'input:not([type=hidden]),select,textarea'

function linkLabels(root) {
  root.querySelectorAll('.form-group').forEach(g => {
    const label = g.querySelector(':scope > label'), controls = g.querySelectorAll(CONTROL)
    if (!label || label.htmlFor || label.querySelector(CONTROL) || controls.length !== 1) return
    const c = controls[0]
    if (!c.id) c.id = `lb-f${++uid}`
    label.htmlFor = c.id
  })
}

function markDialogs(root) {
  root.querySelectorAll('.modal:not([role])').forEach(m => {
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true')
    const t = m.querySelector('.modal-title')
    if (t) { if (!t.id) t.id = `lb-t${++uid}`; m.setAttribute('aria-labelledby', t.id) }
    m.dataset.opener = ''  // marker; the opener itself is kept below
    if (!m.contains(document.activeElement)) { opener.push(document.activeElement); m.querySelector(CONTROL + ',button')?.focus() }
    else opener.push(null)
  })
}

const opener = []
export function startA11y() {
  const run = () => { linkLabels(document.body); markDialogs(document.body) }
  new MutationObserver(run).observe(document.body, { childList: true, subtree: true })
  run()
  document.addEventListener('keydown', e => {  // keep Tab inside the open dialog (dialogs using useDialog already do; this only acts at the edges)
    if (e.key !== 'Tab' || e.defaultPrevented) return
    const m = [...document.querySelectorAll('.modal[role=dialog]')].pop()
    if (!m) return
    const f = [...m.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
    if (!f.length) return
    if (!m.contains(document.activeElement)) { e.preventDefault(); f[0].focus() }
    else if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus() }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
  })
  // when the last dialog closes, focus goes back to what opened it
  let open = 0
  new MutationObserver(() => {
    const n = document.querySelectorAll('.modal[role=dialog]').length
    if (n < open) { const o = opener.pop(); if (o && document.contains(o) && (!document.activeElement || document.activeElement === document.body)) o.focus() }
    open = n
  }).observe(document.body, { childList: true, subtree: true })
}
