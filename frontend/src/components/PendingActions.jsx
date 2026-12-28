// Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
import { useState } from 'react'
import { confirmAiAction } from '../utils/api.js'

// Changes the assistant proposed; nothing is written until the user clicks Allow.
export function PendingActions({ actions, toast }) {
  const [state, setState] = useState({}) // index -> 'busy' | 'done'
  if (!actions?.length) return null
  const allow = async (a, i) => {
    setState(s => ({ ...s, [i]: 'busy' }))
    try { await confirmAiAction(a); setState(s => ({ ...s, [i]: 'done' })) }
    catch (e) { setState(s => ({ ...s, [i]: undefined })); toast?.(e.message, 'error') }
  }
  return actions.map((a, i) => (
    <div key={i} style={{ marginTop: 6, padding: 8, border: '1px solid var(--border)', borderRadius: 6, fontSize: 12, color: 'var(--text2)' }}>
      <div style={{ fontWeight: 600 }}>{a.name === 'add_note' ? `Add a note to experiment #${a.input.entry_id}`
        : a.name === 'draft_protocol' ? 'Save a protocol draft (marked as an unverified AI draft)'
        : `Create an experiment in project #${a.input.project_id}`}</div>
      <div style={{ whiteSpace: 'pre-wrap', margin: '4px 0' }}>{[a.input.title, a.input.text, a.input.notes, a.input.steps_markdown,
          a.input.gaps && `Not stated in the source:\n${a.input.gaps}`, a.input.source_citation && `Source: ${a.input.source_citation}`].filter(Boolean).join('\n')}</div>
      <button className="btn btn-primary btn-sm" disabled={!!state[i]} onClick={() => allow(a, i)}>
        {state[i] === 'done' ? 'Done' : 'Allow'}
      </button>
    </div>
  ))
}
