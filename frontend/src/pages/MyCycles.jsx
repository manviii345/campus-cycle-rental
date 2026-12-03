import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { request, uploadPhoto, formatMoney } from '../api.js'
import Photo from '../Photo.jsx'
import { toast, ask } from '../ui.js'

const EMPTY = {
  title: '', brand: '', model: '', cycleType: 'City', condition: 'Good',
  description: '', pricePerHour: '', location: '',
}
const EMPTY_DAY = { day: '', pickupFrom: '09:00', returnBy: '18:00' }
const CYCLE_TYPES = ['City', 'Road', 'Mountain', 'Hybrid', 'Electric', 'Kids']
const CONDITIONS = ['New', 'Good', 'Fair', 'Needs service']

// FR-04 create listing, FR-05 manage it (edit, pause, remove), FR-09 availability:
// the owner adds the days a cycle can be rented, each with a pickup/return time window.
export default function MyCycles() {
  const [cycles, setCycles] = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState(EMPTY)
  const [editingId, setEditingId] = useState(null)
  const [dayForms, setDayForms] = useState({}) // cycleId -> {day, pickupFrom, returnBy}
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const notice = ''
  const setNotice = (m) => { if (m) toast(m) }

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const location = useLocation()

  async function load() {
    setLoading(true)
    try { setCycles(await request('GET', '/api/cycles/mine')) } catch (err) { setError(err.message) }
    setLoading(false)
  }
  useEffect(() => { load() }, [])

  // Opened from "Edit this listing" on a cycle page: jump straight into edit mode.
  useEffect(() => {
    const editId = location.state && location.state.editId
    if (!editId || cycles.length === 0 || editingId) return
    const c = cycles.find((x) => x.id === editId)
    if (c) startEdit(c)
  }, [cycles, location.state])

  function startEdit(c) {
    setEditingId(c.id)
    setForm({
      title: c.title || '', brand: c.brand || '', model: c.model || '',
      cycleType: c.cycleType || 'City', condition: c.condition || 'Good',
      description: c.description || '', pricePerHour: c.pricePerHour,
      location: c.location || '',
    })
    window.scrollTo(0, 0)
  }

  async function submit(e) {
    e.preventDefault()
    if (submitting) return // one listing per click: a second click while saving is ignored
    setSubmitting(true)
    setError(''); setNotice('')
    const payload = { ...form, pricePerHour: Number(form.pricePerHour) }
    try {
      if (editingId) {
        await request('PUT', `/api/cycles/${editingId}`, payload)
        setNotice('Listing updated.')
      } else {
        await request('POST', '/api/cycles', payload)
        setNotice('Listing created. Next step: add at least one rentable day under "Rentable days" on your new listing. Renters cannot book it until you do.')
      }
      setForm(EMPTY); setEditingId(null)
      load()
    } catch (err) { setError(err.message) }
    setSubmitting(false)
  }

  async function setStatus(c, status) {
    setError('')
    try { await request('PUT', `/api/cycles/${c.id}`, { status }); load() } catch (err) { setError(err.message) }
  }

  async function remove(c) {
    if (!(await ask({ title: `Remove "${c.title}"?`, body: 'Past bookings are kept for history.', confirmLabel: 'Remove', danger: true }))) return
    setError('')
    try { await request('DELETE', `/api/cycles/${c.id}`); load() } catch (err) { setError(err.message) }
  }

  async function addPhoto(c, file) {
    if (!file) return
    setError('')
    try { await uploadPhoto(c.id, file); load() } catch (err) { setError(err.message) }
  }

  async function deletePhoto(c, photoId) {
    setError('')
    try { await request('DELETE', `/api/cycles/${c.id}/photos/${photoId}`); load() } catch (err) { setError(err.message) }
  }

  function dayForm(c) {
    return dayForms[c.id] || EMPTY_DAY
  }

  function setDayForm(c, key, value) {
    setDayForms({ ...dayForms, [c.id]: { ...dayForm(c), [key]: value } })
  }

  async function addDay(c) {
    setError('')
    const f = dayForm(c)
    if (!f.day) { setError('Pick a day first.'); return }
    try {
      await request('POST', `/api/cycles/${c.id}/availability`, f)
      setDayForms({ ...dayForms, [c.id]: EMPTY_DAY })
      load()
    } catch (err) { setError(err.message) }
  }

  async function removeDay(c, availId) {
    setError('')
    try { await request('DELETE', `/api/cycles/${c.id}/availability/${availId}`); load() } catch (err) { setError(err.message) }
  }
  // Re-saves a leftover day as-is: the owner's explicit keep, which confirms it for booking.
  async function confirmDay(c, a) {
    setError('')
    try {
      await request('POST', `/api/cycles/${c.id}/availability`, { day: a.day, pickupFrom: a.pickupFrom, returnBy: a.returnBy })
      load()
    } catch (err) { setError(err.message) }
  }

  return (
    <div className="page">
      <h2>My cycles</h2>
      {notice && <div className="notice">{notice}</div>}
      {error && <div className="error">{error}</div>}

      <div className="card" id="listing-form">
        {editingId && <p className="notice">Editing this listing. Change the fields below and press <strong>Save changes</strong>.</p>}
        <h3>{editingId ? 'Edit listing' : 'List a cycle for rent'}</h3>
        <form onSubmit={submit}>
          <div className="filters">
            <div><label>Title *</label><input autoFocus={!!editingId} value={form.title} onChange={set('title')} required placeholder="Hero Sprint 26T" /></div>
            <div><label>Brand</label><input value={form.brand} onChange={set('brand')} /></div>
            <div><label>Model</label><input value={form.model} onChange={set('model')} /></div>
            <div><label>Type</label>
              <select value={form.cycleType} onChange={set('cycleType')}>
                {CYCLE_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div><label>Condition</label>
              <select value={form.condition} onChange={set('condition')}>
                {CONDITIONS.map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div><label>Price per hour (Rs.) *</label><input type="number" min="1" step="0.01" value={form.pricePerHour} onChange={set('pricePerHour')} required /></div>
            <div><label>Pickup area</label><input value={form.location} onChange={set('location')} placeholder="e.g. Main Gate, Hostel H" /></div>
          </div>
          <label>Description</label>
          <textarea value={form.description} onChange={set('description')} placeholder="Gears, lock included, ideal for campus commute..." />
          <div className="button-row">
            <button type="submit" disabled={submitting}>{submitting ? 'Saving...' : editingId ? 'Save changes' : 'Create listing'}</button>
            {editingId && <button type="button" className="secondary" onClick={() => { setEditingId(null); setForm(EMPTY) }}>Cancel edit</button>}
          </div>
        </form>
      </div>

      {loading && <div className="card skeleton"><div className="sk-line" /><div className="sk-line" /><div className="sk-line short" /></div>}
      {!loading && cycles.length === 0 && <div className="empty"><div className="empty-art">&#128690;</div><h3>No cycles listed yet</h3><p className="muted">List your first cycle above and it will show up here.</p></div>}
      {cycles.map((c) => (
        <div className="card" key={c.id}>
          <h3>{c.title} <span className={`badge ${c.status}`}>{c.status}</span></h3>
          {!c.pricingConfirmed && (
            <p className="warning">
              Not bookable yet: set this cycle's hourly price (Edit below) and add rentable days before renters can book it.
              The current rate shown is only a starting point converted from the old daily price.
            </p>
          )}
          <p className="muted">
            {formatMoney(c.pricePerHour)}/hour{c.pricingConfirmed ? '' : ' (unconfirmed)'} - {c.location || 'no area set'}
          </p>
          <div className="photo-strip">
            {c.photos.map((p) => (
              <span key={p.id}>
                <Photo url={p.url} alt="cycle" /><br />
                <a href="#" onClick={(e) => { e.preventDefault(); deletePhoto(c, p.id) }}>remove</a>
              </span>
            ))}
            <label className="add-photo-tile">
              + Add a photo
              <input type="file" accept="image/jpeg,image/png" style={{ display: 'none' }} onChange={(e) => addPhoto(c, e.target.files[0])} />
            </label>
          </div>

          <h4>Rentable days</h4>
          {(!c.availability || c.availability.length === 0) && (
            <p className="warning">Step 2: add at least one day below (pick a day, pickup and return times, then "Add day"). Renters cannot book this cycle until you do.</p>
          )}
          {(c.availability || []).map((a) => (
            <p key={a.id} className="muted">
              {a.day} - pickup from {a.pickupFrom}, return by {a.returnBy}
              {a.confirmed === false && (
                <strong> (needs confirmation -{' '}
                  <a href="#" onClick={(e) => { e.preventDefault(); confirmDay(c, a) }}>keep this day</a>)
                </strong>
              )}
              {' '}<a href="#" onClick={(e) => { e.preventDefault(); removeDay(c, a.id) }}>remove</a>
            </p>
          ))}
          <div className="filters">
            <div><label>Day</label><input type="date" value={dayForm(c).day} onChange={(e) => setDayForm(c, 'day', e.target.value)} /></div>
            <div><label>Pickup from</label><input type="time" step="900" value={dayForm(c).pickupFrom} onChange={(e) => setDayForm(c, 'pickupFrom', e.target.value)} /></div>
            <div><label>Return by</label><input type="time" step="900" value={dayForm(c).returnBy} onChange={(e) => setDayForm(c, 'returnBy', e.target.value)} /></div>
            <div><button type="button" className="secondary" onClick={() => addDay(c)}>Add day</button></div>
          </div>

          <div className="button-row">
            <button className="secondary" onClick={() => startEdit(c)}>Edit</button>
            {c.status === 'AVAILABLE'
              ? <button className="secondary" onClick={() => setStatus(c, 'PAUSED')}>Pause</button>
              : <button className="secondary" onClick={() => setStatus(c, 'AVAILABLE')}>Make available</button>}
            <button className="danger" onClick={() => remove(c)}>Remove</button>
          </div>
        </div>
      ))}
    </div>
  )
}
