// Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
// App-wide accessibility for markup the components share: labels tied to their field, dialog roles, focus into and back out of dialogs.
// shortcut: works on the rendered DOM, so new forms are covered without edits; replace it with a shared <Field> component if forms are reworked.
let uid = 0
const CONTROL = 'input:not([type=hidden]),select,textarea'

function linkLabels(root) {
  root.querySelectorAll('.form-group, [data-lb-field]').forEach(g => {
    const label = g.querySelector(':scope > label, :scope > .lb-label'), controls = g.querySelectorAll(CONTROL)
    if (label?.textContent.includes('µ')) label.style.textTransform = 'none'  // uppercase would turn µm into the Greek capital Mu
    if (!label || label.htmlFor || label.id.startsWith('lb-l') || label.querySelector(CONTROL) || !controls.length) return
    const c = controls[0]
    if (c.getAttribute('aria-label') || c.getAttribute('aria-labelledby') || (c.type === 'checkbox' && controls.length > 1)) return
    if (label.tagName === 'LABEL') { if (!c.id) c.id = `lb-f${++uid}`; label.htmlFor = c.id }
    else { label.id = label.id || `lb-l${++uid}`; c.setAttribute('aria-labelledby', label.id) }  // a div used as a label
  })
}

function markDialogs(root) {
  root.querySelectorAll('.modal:not([data-lb-dlg])').forEach(m => {  // also dialogs that set their own role
    m.dataset.lbDlg = '1'
    if (!m.hasAttribute('role')) m.setAttribute('role', 'dialog')
    if (!m.hasAttribute('aria-modal')) m.setAttribute('aria-modal', 'true')
    const t = m.querySelector('.modal-title, .modal-header strong, .modal-header h2, .modal-header h3, .modal-header > span')
    if (t && !m.hasAttribute('aria-labelledby') && !m.hasAttribute('aria-label')) { if (!t.id) t.id = `lb-t${++uid}`; m.setAttribute('aria-labelledby', t.id) }
    opener.push(lastOutside && { el: lastOutside, text: lastOutside.textContent?.trim(), tag: lastOutside.tagName })  // what had focus before the dialog opened (an autofocused field would hide it)
    if (!m.contains(document.activeElement)) m.querySelector(CONTROL + ',button')?.focus()
  })
}

// Elements the components make clickable with cursor:pointer (div, span, row) get keyboard access: Tab reaches them, Enter or Space clicks.
function makeKeyboardClickable(root) {
  root.querySelectorAll('[style*="cursor: pointer"]:not([data-lb-key]), .sb-proj:not([data-lb-key]), .act-hdr-left:not([data-lb-key])').forEach(el => {
    if (/^(BUTTON|A|INPUT|SELECT|TEXTAREA|LABEL|OPTION)$/.test(el.tagName) || el.style.position === 'fixed') return
    el.dataset.lbKey = '1'
    if (!el.hasAttribute('tabindex')) el.tabIndex = 0
    if (el.tagName !== 'TR' && el.tagName !== 'TD' && !el.hasAttribute('role')) el.setAttribute('role', 'button')
  })
}

const opener = []
let lastOutside = null
export function startA11y() {
  document.addEventListener('focusin', e => { if (!e.target.closest?.('.modal')) lastOutside = e.target })
  document.addEventListener('keydown', e => {
    const el = e.target
    if ((e.key === 'Enter' || e.key === ' ') && el?.dataset?.lbKey && !e.defaultPrevented) { e.preventDefault(); el.click() }
  })
  const run = () => { linkLabels(document.body); markDialogs(document.body); makeKeyboardClickable(document.body) }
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
    if (n < open) {
      const o = opener.pop()
      // after React has settled: the opener itself, or (if it was re-rendered) the same-looking element
      if (o) requestAnimationFrame(() => {
        if (document.activeElement && document.activeElement !== document.body) return
        const el = document.contains(o.el) ? o.el : o.text && [...document.querySelectorAll(o.tag.toLowerCase())].find(e => e.textContent.trim() === o.text)
        el?.focus()
      })
    }
    open = n
  }).observe(document.body, { childList: true, subtree: true })
}
