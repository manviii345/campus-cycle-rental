import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { request, formatMoney } from '../api.js'
import Photo from '../Photo.jsx'

const isoDay = (offset) => new Date(Date.now() + offset * 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10)

// Fixed quarter-hour clock choices for the search times (user-confirmed rule).
const TIME_OPTIONS = []
for (let h = 0; h < 24; h++) {
  for (const m of [0, 15, 30, 45]) {
    TIME_OPTIONS.push(String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'))
  }
}

// FR-06 browse + FR-07 search by day and time interval only.
export default function Browse() {
  const [filters, setFilters] = useState({ date: '', timeFrom: '', timeTo: '' })
  const [cycles, setCycles] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [sort, setSort] = useState('soonest')

  const set = (key) => (e) => setFilters({ ...filters, [key]: e.target.value })

  async function load(f = filters) {
    setError('')
    setLoading(true)
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(f)) {
      if (value) params.set(key, value)
    }
    try {
      setCycles(await request('GET', '/api/cycles?' + params.toString()))
    } catch (err) {
      setError(err.message)
    }
    setLoading(false)
  }

  function quickDay(offset) {
    const f = { ...filters, date: isoDay(offset), timeFrom: filters.timeFrom || '09:00', timeTo: filters.timeTo || '10:00' }
    setFilters(f)
    load(f)
  }

  const sorted = [...cycles].sort((a, b) =>
    sort === 'price' ? a.pricePerHour - b.pricePerHour : sort === 'rating' ? (b.ownerRating || 0) - (a.ownerRating || 0) : 0)

  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="page">
      <p className="eyebrow">Campus peer-to-peer rentals</p>
      <h2 className="hero">Find a cycle to rent <em>on campus.</em></h2>
      <p className="lede">Students list their own cycles. Borrow one for a few hours and hand it back when you are done.</p>
      <div className="card">
        <div className="filters">
          <div><label>Day</label><input type="date" value={filters.date} onChange={set('date')} /></div>
          <div><label>Pickup time</label>
            <select value={filters.timeFrom} onChange={set('timeFrom')} disabled={!filters.date}>
              <option value="">--:--</option>
              {TIME_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div><label>Return time</label>
            <select value={filters.timeTo} onChange={set('timeTo')} disabled={!filters.date}>
              <option value="">--:--</option>
              {TIME_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div><button className="primary" onClick={() => load()}>Search</button></div>
        </div>
        <div className="chip-row">
          <button className="chip-btn" onClick={() => quickDay(0)}>Today</button>
          <button className="chip-btn" onClick={() => quickDay(1)}>Tomorrow</button>
          <span className="spacer" />
          <label className="sort">Sort
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="soonest">Soonest</option><option value="price">Lowest price</option><option value="rating">Best rated</option>
            </select>
          </label>
        </div>
      </div>

      {error && <div className="error">{error}</div>}
      {loading && <div className="grid">{[0, 1, 2].map((i) => <div className="card skeleton" key={i}><div className="sk-img" /><div className="sk-line" /><div className="sk-line short" /></div>)}</div>}
      {!loading && cycles.length === 0 && !error && (
        <div className="empty"><div className="empty-art">&#128690;</div><h3>No cycles for this slot</h3><p className="muted">Try another day or a different time window.</p></div>
      )}

      <div className="grid">
        {!loading && sorted.map((c) => {
          // With a day filter active, show that day's window (not the cycle's first day),
          // so the card matches what was searched.
          const days = c.availability || []
          const shown = (filters.date && days.find((a) => a.day === filters.date)) || days[0]
          return (
          <Link className="card cycle-card card-link" key={c.id} to={`/cycles/${c.id}`}>
            <div className="photo-wrap"><Photo url={c.photos.length > 0 ? c.photos[0].url : null} alt={c.title} /><span className="price-chip">{formatMoney(c.pricePerHour)}/hr</span></div>
            <h3 className="card-title">{c.title}</h3>
            <div className="muted">{c.brand} {c.model} {c.cycleType ? `- ${c.cycleType}` : ''}</div>
            <div className="muted">
              {c.location}
              {shown
                ? ` - ${filters.date && shown.day === filters.date ? '' : 'next: '}${shown.day} ${shown.pickupFrom}-${shown.returnBy}`
                : ' - no upcoming days'}
            </div>
            <p>
              <strong>{formatMoney(c.pricePerHour)}</strong>/hour
              {c.ownerRating != null && (
                <span className="muted"> &nbsp;|&nbsp; owner <span className="stars">★</span> {Number(c.ownerRating).toFixed(1)}</span>
              )}
            </p>
          </Link>
          )
        })}
      </div>
    </div>
  )
}
