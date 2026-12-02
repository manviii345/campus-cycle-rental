import { useEffect, useState } from 'react'
import { request, formatDate } from '../api.js'
import { toast, ask } from '../ui.js'

// Site-level feedback from real users. Nothing is pre-filled: the list stays empty
// until someone who completed a rental writes an entry and agrees to show it.
export default function Testimonials() {
  const [data, setData] = useState(null)
  const [form, setForm] = useState({ rating: 5, comment: '', consent: false })
  const [editing, setEditing] = useState(false)
  const notice = ''
  const setNotice = (m) => { if (m) toast(m) }
  const [error, setError] = useState('')

  function load(next) {
    setData(next)
    if (next.mine) setForm({ rating: next.mine.rating, comment: next.mine.comment, consent: true })
  }

  useEffect(() => {
    request('GET', '/api/testimonials').then(load).catch((e) => setError(e.message))
  }, [])

  async function save(e) {
    e.preventDefault()
    setError(''); setNotice('')
    try {
      load(await request('PUT', '/api/testimonials', { ...form, rating: Number(form.rating) }))
      setEditing(false)
      setNotice('Thanks, your feedback is now on the page.')
    } catch (err) { setError(err.message) }
  }

  async function remove() {
    if (!(await ask({ title: 'Remove your feedback?', body: 'It will disappear from the page.', confirmLabel: 'Remove', danger: true }))) return
    setError(''); setNotice('')
    try {
      const next = await request('DELETE', '/api/testimonials')
      setForm({ rating: 5, comment: '', consent: false })
      setData(next)
      setNotice('Your feedback was removed.')
    } catch (err) { setError(err.message) }
  }

  if (!data) return <div className="page-narrow">{error ? <div className="error">{error}</div> : <p className="muted">Loading...</p>}</div>

  const showForm = data.canPost && (!data.mine || editing)

  return (
    <div className="page-narrow" style={{ maxWidth: 720 }}>
      <h2>What students say</h2>
      <p className="muted">Feedback about Campus Cycle Rental from people who have completed a rental.</p>
      {notice && <div className="notice">{notice}</div>}
      {error && <div className="error">{error}</div>}

      {data.mine && !editing && (
        <p>
          <button type="button" onClick={() => setEditing(true)}>Edit my feedback</button>{' '}
          <button type="button" onClick={remove}>Remove it</button>
        </p>
      )}

      {showForm && (
        <form className="card" onSubmit={save}>
          <h3>{data.mine ? 'Edit your feedback' : 'Share your experience'}</h3>
          <label>Rating</label>
          <select value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })}>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? 's' : ''}</option>)}
          </select>
          <label>Your comment</label>
          <textarea rows={4} maxLength={600} value={form.comment} required
            onChange={(e) => setForm({ ...form, comment: e.target.value })} />
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={form.consent} style={{ width: 'auto' }}
              onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
            Show my name and comment on this page
          </label>
          <div className="button-row">
            <button type="submit">{data.mine ? 'Save changes' : 'Post feedback'}</button>
            {editing && <button type="button" onClick={() => { setEditing(false); load(data) }}>Cancel</button>}
          </div>
        </form>
      )}

      {!data.canPost && !data.mine && (
        <p className="muted">You can add your own feedback here once you have completed a rental.</p>
      )}

      {data.items.length === 0 && (
        <p className="muted">{data.canPost ? 'No feedback yet. Be the first to share yours above.' : 'No feedback yet.'}</p>
      )}
      {data.items.map((t, i) => (
        <div className="card" key={i}>
          <span className="stars">{'★'.repeat(t.rating)}</span>
          <p>{t.comment}</p>
          <p className="muted">{t.name}, {formatDate(t.createdAt)}</p>
        </div>
      ))}
    </div>
  )
}
