import { useEffect, useState } from 'react'
import { on } from './ui.js'

// Renders toasts (auto-hide after 3.5 s) and the confirm dialog.
export default function UiHost() {
  const [toasts, setToasts] = useState([])
  const [dialog, setDialog] = useState(null)

  useEffect(() => on('toast', (t) => {
    const id = Math.random()
    setToasts((l) => [...l, { ...t, id }])
    setTimeout(() => setToasts((l) => l.filter((x) => x.id !== id)), 3500)
  }), [])
  useEffect(() => on('ask', setDialog), [])

  function close(answer) { dialog.resolve(answer); setDialog(null) }

  return (
    <>
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.type}`}>{t.message}</div>)}
      </div>
      {dialog && (
        <div className="modal" role="dialog" aria-modal="true" onClick={() => close(false)}>
          <div className="card dialog" onClick={(e) => e.stopPropagation()}>
            <h3>{dialog.title}</h3>
            {dialog.body && <p className="muted">{dialog.body}</p>}
            <div className="button-row">
              <button className={dialog.danger ? 'danger' : 'primary'} autoFocus onClick={() => close(true)}>{dialog.confirmLabel || 'Yes, continue'}</button>
              <button className="secondary" onClick={() => close(false)}>Keep it</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
