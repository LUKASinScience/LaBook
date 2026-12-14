import { useEffect } from 'react'
import { X } from 'lucide-react'
import { TOURS } from './TourOverlay.jsx'

// Overview of all guided tours; the Tutorial button opens this.
export function TourHub({ onClose, onStart, onFullTutorial }) {
  useEffect(() => { const h = e => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [onClose])
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="tour-hub-title" onClick={e => e.stopPropagation()}
        style={{ background: 'var(--surface)', borderRadius: 14, width: 'min(760px, 94vw)', maxHeight: '88vh', overflowY: 'auto', padding: 22, boxShadow: '0 8px 40px rgba(0,0,0,.18)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }}>
          <div>
            <div id="tour-hub-title" style={{ fontSize: 17, fontWeight: 600, color: 'var(--text)' }}>Guided tours</div>
            <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 2 }}>Pick a topic. Each tour takes about a minute and clicks through the app for you.</div>
          </div>
          <button className="btn btn-ghost btn-sm" aria-label="Close" onClick={onClose}><X size={14} /></button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
          {Object.entries(TOURS).map(([k, t]) => (
            <button key={k} onClick={() => onStart(k)} autoFocus={k === 'start'}
              style={{ textAlign: 'left', cursor: 'pointer', padding: 12, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface2)', fontFamily: 'var(--font)' }}>
              <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--blue)' }}>{t.area} · {t.steps.length} steps</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', margin: '3px 0' }}>{t.label}</div>
              <div style={{ fontSize: 12, color: 'var(--text3)', lineHeight: 1.45 }}>{t.desc}</div>
            </button>
          ))}
        </div>
        <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
          <button className="btn btn-sm" onClick={onFullTutorial}>Read the full tutorial…</button>
        </div>
      </div>
    </div>
  )
}
